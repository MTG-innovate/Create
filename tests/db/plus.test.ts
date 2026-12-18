import { readFileSync } from "node:fs";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RLS_DENIED, addMember, as, asVisitor, createFamily, createInvitation, createPerson, errorCode, pool, tryAs, type Family, type Person } from "./helpers";

// Josiah Care Plus: Free is the owner and one more person; Plus is the whole
// Care Circle. Starting Plus changes things for every Care Circle, so those
// tests run inside one transaction that is always rolled back.

const SECRET = "test-billing-secret";
const REMINDER_SECRET = "test-plus-reminder-secret";

let fam: Family;
let helper: Person;
let stranger: Person;

beforeAll(async () => {
  fam = await createFamily(await createPerson("Plus Owner"), "Plus Care Circle", "Ivy");
  helper = await addMember(fam, await createPerson("Plus Helper"), { role: "helper", view: ["diary"], edit: ["diary"] });
  stranger = await createPerson("Plus Stranger");
  await pool.query("insert into private.billing_sender (secret_hash) values (sha256(convert_to($1, 'UTF8'))) on conflict do nothing", [SECRET]);
});

afterAll(() => pool.end());

/** Runs fn in a transaction that is rolled back, switching to a person with asPerson(). */
async function inRollback(fn: (client: pg.PoolClient, asPerson: (p: Person) => Promise<void>) => Promise<void>) {
  const client = await pool.connect();
  const asPerson = async (p: Person) => {
    await client.query("reset role");
    await client.query("set local role authenticated");
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: p.id, email: p.email, role: "authenticated" })]);
  };
  try {
    await client.query("begin");
    await fn(client, asPerson);
  } finally {
    await client.query("rollback");
    client.release();
  }
}

const tryQuery = async (client: pg.PoolClient, sql: string, params: unknown[] = []) => {
  await client.query("savepoint s");
  try {
    await client.query(sql, params);
    await client.query("release savepoint s");
    return "ok";
  } catch (error) {
    await client.query("rollback to savepoint s");
    return (error as { code?: string }).code ?? String(error);
  }
};

const invite = (family: string, email: string) =>
  `select * from public.create_invitation('${family}', '${email}', 'family')`;

const record = (family: string, status: string, periodEnd: string, eventAt: string, secret = SECRET) => [
  "select public.record_subscription($1, $2, 'cus_test', 'sub_test', $3, 'month', $4, false, $5)",
  [secret, family, status, periodEnd, eventAt],
] as const;

describe("before Plus begins", () => {
  it("everyone has Plus, and members can see their plan", async () => {
    const owner = (await as(fam.owner, (q) => q("select public.family_plan($1) as p", [fam.id]))).rows[0].p;
    expect(owner).toMatchObject({ plus: true, enforced: false, free_people: 2, people: 2 });
    const theirs = (await as(helper, (q) => q("select public.family_plan($1) as p", [fam.id]))).rows[0].p;
    expect(theirs.plus).toBe(true);
    expect(await errorCode(tryAs(stranger, (q) => q("select public.family_plan($1)", [fam.id])))).toBe(RLS_DENIED);
    expect(await errorCode(asVisitor((q) => q("select public.family_plan($1)", [fam.id])))).toBe(RLS_DENIED);
  });

  it("no one in the app can read or change subscriptions directly", async () => {
    for (const sql of ["select * from private.subscriptions", "select * from private.billing", "update private.billing set plus_starts_at = now()"]) {
      expect(await errorCode(tryAs(fam.owner, (q) => q(sql)))).toBe(RLS_DENIED);
    }
  });
});

describe("the payment webhook", () => {
  it("needs the secret, and only owners see the payment details", async () => {
    const [sql, params] = record(fam.id, "active", "2099-01-01", "2026-12-20T00:00:00Z", "wrong");
    expect(await errorCode(asVisitor((q) => q(sql, [...params])))).toBe(RLS_DENIED);
    await inRollback(async (client, asPerson) => {
      await client.query("set local role anon");
      const [ok, okParams] = record(fam.id, "active", "2099-01-01", "2026-12-20T00:00:00Z");
      await client.query(ok, [...okParams]);
      await asPerson(fam.owner);
      const owner = (await client.query("select public.family_plan($1) as p", [fam.id])).rows[0].p;
      expect(owner).toMatchObject({ status: "active", interval: "month", customer: "cus_test" });
      await asPerson(helper);
      const theirs = (await client.query("select public.family_plan($1) as p", [fam.id])).rows[0].p;
      expect(theirs).toMatchObject({ status: "active", interval: null, customer: null });
    });
  });

  it("never lets an older event overwrite a newer one", async () => {
    await inRollback(async (client) => {
      const [newer, newerParams] = record(fam.id, "canceled", "2026-12-25", "2026-12-21T00:00:00Z");
      const [older, olderParams] = record(fam.id, "active", "2099-01-01", "2026-12-20T00:00:00Z");
      await client.query(newer, [...newerParams]);
      await client.query(older, [...olderParams]);
      expect((await client.query("select status from private.subscriptions where family_id = $1", [fam.id])).rows[0].status).toBe("canceled");
    });
  });
});

describe("once Plus begins", () => {
  it("Free is the owner and one more person, counting open invitations; revoking frees the spot", async () => {
    await inRollback(async (client, asPerson) => {
      await client.query("update private.billing set plus_starts_at = now() - interval '1 day'");
      const solo = await createPerson("Plus Solo Owner");
      await asPerson(solo);
      const fid = (await client.query("select public.create_family('Solo', 'Kai') as id")).rows[0].id;
      expect((await client.query("select public.family_plan($1) as p", [fid])).rows[0].p).toMatchObject({ plus: false, enforced: true, people: 1 });

      const first = (await client.query(invite(fid, "first@example.test"))).rows[0].invitation_id;
      expect(await tryQuery(client, invite(fid, "second@example.test"))).toBe("22023");
      await client.query("select public.revoke_invitation($1)", [first]);
      expect(await tryQuery(client, invite(fid, "second@example.test"))).toBe("ok");
    });
  });

  it("a Care Circle that is already bigger keeps everyone but cannot add more", async () => {
    // fam already has the owner and a helper.
    await inRollback(async (client, asPerson) => {
      await client.query("update private.billing set plus_starts_at = now() - interval '1 day'");
      await asPerson(fam.owner);
      expect(await tryQuery(client, invite(fam.id, "more@example.test"))).toBe("22023");
      expect((await client.query("select count(*)::int as n from public.family_members where family_id = $1", [fam.id])).rows[0].n).toBe(2);
    });
  });

  it("an invitation sent before Plus began cannot be accepted into a full Free circle", async () => {
    const late = await createPerson("Plus Late Joiner");
    const token = await createInvitation(fam, late.email, { role: "family" });
    await inRollback(async (client, asPerson) => {
      await client.query("update private.billing set plus_starts_at = now() - interval '1 day'");
      await asPerson(late);
      expect(await tryQuery(client, "select public.accept_invitation($1)", [token])).toBe("22023");
    });
  });

  it("a paid-up, past-due or comped Care Circle can add everyone; a canceled one cannot", async () => {
    await inRollback(async (client, asPerson) => {
      await client.query("update private.billing set plus_starts_at = now() - interval '1 day'");
      for (const [status, end, can] of [
        ["active", "2099-01-01", "ok"],
        ["past_due", "2099-01-01", "ok"],
        ["active", "2000-01-01", "22023"],
        ["canceled", "2099-01-01", "22023"],
      ] as const) {
        await client.query("reset role");
        await client.query("delete from private.subscriptions where family_id = $1", [fam.id]);
        const [sql, params] = record(fam.id, status, end, "2026-12-20T00:00:00Z");
        await client.query(sql, [...params]);
        await asPerson(fam.owner);
        expect(await tryQuery(client, invite(fam.id, `${status}-${end}@example.test`)), `${status} until ${end}`).toBe(can);
      }
      await client.query("reset role");
      await client.query("update private.subscriptions set comped = true where family_id = $1", [fam.id]);
      await asPerson(fam.owner);
      expect(await tryQuery(client, invite(fam.id, "comped@example.test"))).toBe("ok");
    });
  });

  it("reminders go only to Care Circles on Plus", async () => {
    await inRollback(async (client) => {
      await client.query("insert into private.reminder_sender (secret_hash) values (sha256(convert_to($1, 'UTF8'))) on conflict do nothing", [REMINDER_SECRET]);
      await client.query(
        "insert into public.push_devices (family_id, user_id, endpoint, p256dh, auth_key) values ($1, $2, 'https://push.example.test/plus', 'p', 'a')",
        [fam.id, fam.owner.id],
      );
      const included = async () =>
        ((await client.query("select public.reminder_data($1) as d", [REMINDER_SECRET])).rows[0].d as { id: string }[]).some((f) => f.id === fam.id);
      expect(await included()).toBe(true);
      await client.query("update private.billing set plus_starts_at = now() - interval '1 day'");
      expect(await included()).toBe(false);
      await client.query("insert into private.subscriptions (family_id, comped) values ($1, true)", [fam.id]);
      expect(await included()).toBe(true);
    });
  });
});

describe("the migration", () => {
  it("keeps every family, and the rollback undoes it", async () => {
    const migration = readFileSync("supabase/migrations/20261219000000_plus.sql", "utf8");
    const rollback = readFileSync("supabase/rollbacks/20261219000000_plus.sql", "utf8");
    await inRollback(async (client) => {
      const before = (await client.query("select count(*)::int as n from public.families")).rows[0].n;
      await client.query(rollback);
      expect((await client.query("select to_regclass('private.subscriptions') as t")).rows[0].t).toBeNull();
      await client.query(migration);
      expect((await client.query("select count(*)::int as n from public.families")).rows[0].n).toBe(before);
      expect((await client.query("select plus_starts_at from private.billing")).rows[0].plus_starts_at).toBeNull();
    });
  });
});

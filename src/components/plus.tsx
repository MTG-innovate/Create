import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { PLUS, hasSubscription, planSummary, type Plan } from "@/lib/billing";
import { managePlus, startPlus } from "@/app/f/[familyId]/settings/plan-actions";

/** Shown where a Plus feature would be, for a Care Circle on Free. Nothing is lost: it all comes back with Plus. */
export function PlusNote({ familyId, owner, what }: { familyId: string; owner: boolean; what: string }) {
  return (
    <section className="card pad">
      <p className="eyebrow">{PLUS.name}</p>
      <p>{what} is part of {PLUS.name}. Everything already saved is kept.</p>
      {owner ? (
        <div className="actions">
          <Link className="btn small primary" href={`/f/${familyId}/settings#plan`}>
            See Josiah Care Plus
          </Link>
        </div>
      ) : (
        <p className="muted small">Ask the owner of this Care Circle about Josiah Care Plus.</p>
      )}
    </section>
  );
}

/** The Care Circle's plan, in Settings. Everyone sees it; only an owner can change it. */
export function PlanCard({ familyId, plan, owner, thanks }: { familyId: string; plan: Plan; owner: boolean; thanks: boolean }) {
  const paying = hasSubscription(plan);
  const canStart = owner && !plan.comped && !paying && Boolean(plan.starts_at);
  return (
    <section className="card pad" id="plan">
      <h2>Your plan</h2>
      {thanks ? (
        <p className="banner" role="status">
          Thank you. Josiah Care Plus will show here as soon as the payment is confirmed, usually within a minute.
        </p>
      ) : null}
      <p>{planSummary(plan)}</p>

      {canStart ? (
        <>
          <p className="muted small">
            <b>Free</b> keeps {PLUS.free}
          </p>
          <p className="muted small" style={{ marginBottom: 4 }}>
            <b>{PLUS.name}</b> adds:
          </p>
          <ul className="muted small" style={{ marginTop: 0 }}>
            {PLUS.includes.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className="actions" style={{ flexWrap: "wrap" }}>
            <ActionForm action={startPlus} submit={`${PLUS.monthly} a month`} pendingLabel="Opening…">
              <input type="hidden" name="familyId" value={familyId} />
              <input type="hidden" name="interval" value="month" />
            </ActionForm>
            <ActionForm action={startPlus} submit={`${PLUS.yearly} a year (save 36%)`} pendingLabel="Opening…" plain>
              <input type="hidden" name="familyId" value={familyId} />
              <input type="hidden" name="interval" value="year" />
            </ActionForm>
          </div>
          <p className="muted small">
            {plan.enforced ? "" : "If you start now, the first payment waits until Josiah Care Plus begins. "}
            Cancel any time in Settings; Plus stays until the end of what you paid for. Card details go to Stripe, never to Josiah Care.
          </p>
        </>
      ) : null}

      {owner && paying && plan.customer ? (
        <ActionForm action={managePlus} submit="Change card, plan or cancel" pendingLabel="Opening…" plain>
          <input type="hidden" name="familyId" value={familyId} />
        </ActionForm>
      ) : null}

      {!owner && !plan.plus ? <p className="muted small">Only the owner of this Care Circle can change the plan.</p> : null}
    </section>
  );
}

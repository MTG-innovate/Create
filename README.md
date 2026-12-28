# Josiah Care

Everyone caring for your child, on the same page. Live at https://josiahcare.com. Josiah Care is one warm, shared place where a
Care Circle of family and helpers looks after someone together. Its first care
journey, **Little Steps**, is for families caring for a
baby or toddler who came home from the NICU. See `docs/BUILD_BRIEF.pdf` for the
product and `docs/little-steps-prototype.html` for every Little Steps screen,
word and behavior.

**Build status:** step 9 of 9, ready for the pilot, with Josiah Care Plus subscriptions through Stripe. Done: data model, sign in, families,
invitations, roles and family separation (step 1); visits with true weekly
recurrence and the Home week view (step 2); the diary and the Home tiles
(step 3); the journey, with the growth chart and wins (step 4); helpers,
practice at home, medicines, settings and the child's photo (step 5); questions to ask and the
visit sheet, ready to show, print or copy (step 6); AI capture of a nurse
text, a therapy handoff or a doctor visit summary, always checked by a person
before it saves (step 7); reminders on each person's phone for visits and the
night feed, and the app can be added to the home screen (step 8); the Josiah
Care name, Care Circles and care journeys, with Little Steps as the first; and
the everyday essentials for a baby's life: corrected age, medicine times with a
"Medicines today" checklist, an emergency card, a pumping log, and equipment and
supplies with reorder dates; and ready for the pilot (step 9): invite-only
sign-up with pilot codes, a Getting started checklist for a new owner, private
feedback to the Josiah Care team, plain privacy and terms pages, and guides for
putting the app online (`docs/DEPLOY.md`) and running the pilot
(`docs/PILOT.md`). Everything updates live for everyone in the Care Circle.

## Stack

- Next.js (App Router, TypeScript), installable on phones later as a PWA
- Supabase: Postgres with row level security, Auth (email link), private Storage
- Vitest for unit and database tests

## How each Care Circle's data is kept separate

A Care Circle is a `families` row in the database, and the person receiving
care is a `children` row; the screens use the new words, the tables keep their
names. The database enforces separation, not the app code. `supabase/migrations` holds the rules:

- Every record has a `family_id`. A signed-in person reaches a family's records
  only through their row in `family_members`.
- Records about a child point at `(child_id, family_id)` together, so a record
  can never name another family's child.
- A record's `family_id` can never change, so someone in two families cannot
  move data between them.
- Roles: **Owner** (everything, including invitations and deleting a child's
  data), **Family** (sees and changes everything), **Viewer** (sees everything,
  changes nothing), **Helper** (sees and changes only the care areas the owner
  picks, such as a home nurse seeing the diary and adding nurse notes, and can
  delete only what they added).
- Invitation links are single use, tied to one email address, expire after 14
  days, and only a hash of the token is stored.
- Every add, change and delete is written to `audit_log` with who did it. Only
  owners can read it, and nobody can edit it.
- `delete_child()` permanently removes a child, every record about them, and
  their audit history, leaving one note that a deletion happened.
- Photos live in a private bucket under `<family_id>/<child_id>/`, are shown
  through signed links that expire after an hour, and a child's record can only
  point at a photo in that child's own folder.
- The family owner can download all the family's records as one JSON file
  (Settings), and permanently delete a child's data, photos included.
- The app has no service key. Every query runs as the signed-in person. The
  one exception is the reminder sender, whose secret lets the database hand
  over only what reminders need (see below).
- Pilot codes and feedback live in the private schema. No one using the app
  can read them, owners included; the operator reads them in Supabase. Only a
  hash of each pilot code is stored, and sign-up is open until the operator
  turns on invite only.
- Subscriptions live in the private schema too. Members see their Care
  Circle's plan through `family_plan()`, and only owners see its payment
  details. Stripe's webhook records payments through `record_subscription()`
  with `BILLING_SECRET`; older events never overwrite newer ones. Free is the
  owner and one more person, enforced by the database on invitations and on
  joining, and reminders go only to Care Circles on Plus. Nothing changes until
  the operator sets `private.billing.plus_starts_at`.
- Reminder settings and push addresses are personal: each person sees only
  their own phones, and the audit trail never copies a push address.

`tests/db` proves all of this with invented families (the Riveras and the
Okafors): one family cannot read, add to, change or delete anything of
another's, and each role can do exactly what it should.

## Run it locally

Needs Node 22, pnpm and Docker.

```bash
pnpm install
pnpm dlx supabase start       # Postgres, Auth, Storage, local mail viewer; applies migrations and the demo seed
cp .env.example .env.local    # fill in the publishable key that `supabase start` prints, and an Anthropic API key if you have one
pnpm dev
```

The sign-in email (`supabase/templates/sign-in.html`) has a link and a code.
Typing the code signs someone in without leaving the app, which matters on a
phone where Josiah Care was added to the Home Screen.

Sign in as `parent@example.com` (Owner), `grandma@example.com` (Family) or
`nurse@example.com` (Helper) and open the sign-in link from the mail viewer at
http://127.0.0.1:54324. The demo child is Josiah; everything else about him is
invented.

## Tests

```bash
pnpm lint && pnpm typecheck && pnpm test   # unit tests
pnpm test:db                               # database tests against `supabase start`
pnpm test:db:local                         # same tests on plain Postgres in Docker, when Supabase can't start
pnpm test:e2e                              # browser tests: needs `supabase start` and the app on :3000
```

Weekly visits are one rule in `visit_series` (start date, every N weeks, end
date). Dates are worked out from it (`src/lib/visits.ts`); a row in `visits`
exists for a series date only when it has its own notes, a new day or time, or
was cancelled.

Diary moments share one table, `moments`, with a `type` and the fields for that
type in `details`. The kinds, their fields and words come from the prototype's
`LOG` config and live in `src/lib/moments.ts`, which also checks submitted
values and works out the night feed total.

The journey (`src/lib/journey.ts`) compares the child only to themself: weight
over time with the gain since each weigh-in, and wins as stars along the chart.
It never uses percentiles or growth standards, and a test keeps it that way.

The visit sheet (`src/lib/visit-sheet.ts`) gathers what a helper should know
before a visit: medicines, recent weight, meals and night feeds, what to keep an
eye on, what other helpers said, practice at home and the questions meant for
that helper. It only includes what the person opening it is allowed to see.

AI capture (`src/lib/capture.ts`, `src/lib/claude.ts`) follows the brief's rules:

- Claude only drafts. The draft opens in the usual diary or visit form and
  nothing is written until a person taps Save.
- Medicine changes from a visit go into the visit notes for a person to act on.
  Claude never edits the medicine list or a dose.
- The Claude API is called only from the server, with `ANTHROPIC_API_KEY` from
  the server's environment. Claude gets only the pasted words or photo,
  nothing else about the family. Photos are shrunk in the browser, passed straight through
  and never stored.
- Without a key, the same screens offer "Type it in myself". The end-to-end
  tests use a stand-in for Claude (`tests/e2e/mock-claude.ts`).

Reminders (`src/lib/reminders.ts`, `src/app/api/reminders/route.ts`) are turned
on by each person, phone by phone, in Settings: the evening before a visit
(from 7 PM), about an hour before, and the night feed at a time they pick until
someone logs it. Reminders show the kind of visit and the time, never notes.
On iPhone they work once Josiah Care is added to the Home Screen.

To send them, set the VAPID keys and `REMINDER_SECRET` (see `.env.example`),
add the secret's hash to the database once:

```sql
insert into private.reminder_sender (secret_hash) values (sha256(convert_to('<REMINDER_SECRET>', 'UTF8')));
```

and have a scheduler call `/api/reminders` every five minutes with the header
`Authorization: Bearer <REMINDER_SECRET>`. Supabase Cron can do it:

```sql
select cron.schedule('little-steps-reminders', '*/5 * * * *', $$
  select net.http_get('https://<your app>/api/reminders', headers := jsonb_build_object('Authorization', 'Bearer <REMINDER_SECRET>'))
$$);
```

Josiah Care Plus (`src/lib/billing.ts`, `src/lib/stripe.ts`,
`src/app/api/stripe/webhook/route.ts`) is $6.99 a month or $59 a year. Free
keeps visits, the diary, medicines, the Medicines today checklist, the
emergency card, and the owner plus one more person; safety is never behind a
payment. Plus adds the whole Care Circle, AI capture, reminders, visit sheets
and the journey. Owners pay on Stripe's own checkout page and manage or cancel
on Stripe's portal; card details never reach Josiah Care. Moving to Free hides
the Plus screens but deletes nothing. Setup is in `docs/DEPLOY.md`.

The everyday essentials, for a baby home from the NICU:

- **Corrected age.** With a due date in Settings, Home shows the child's age
  from the birthday and the corrected age from the due date
  (`correctedAgeText` in `src/lib/dates.ts`), until age 3.
- **Medicines today.** A medicine can have up to four times of day. Each time is
  a dose to tick off on Home, saved as a diary moment, so everyone sees who gave
  it and when (`src/lib/medicines-today.ts`). Doses and the medicine list change
  only by hand, never by AI.
- **Emergency card** (`src/lib/emergency-card.ts`): allergies, conditions,
  medicines, equipment, the plan, the preferred hospital and the care team on
  one page, with Call 911 and Copy card. Owners and family fill it in; everyone
  in the Care Circle can read it, with only the parts they may see.
- **Pumping** is a diary moment. Its tile joins Home once someone logs a session.
- **Equipment and supplies** (`supplies`, under the medicines care area): the
  feeding pump, oxygen, tube sizes and formula, with who to call and a gentle
  "Reorder by" reminder (`src/lib/supplies.ts`). Equipment shows on the
  emergency card and the visit sheet.

Care journeys (`src/lib/journeys.ts`) are the start of Josiah Care: each person
receiving care follows one journey (`children.journey`), which decides the Home
tiles, the diary kinds, the visit types, the visit sheet and how AI capture
describes the person. Only Little Steps is built so far, and everyone is in it;
its settings are exactly what the app did before, and a test keeps them so.
Everyday Progress and Care Together come later. Risky migrations come with an
undo script in `supabase/rollbacks`, which the database tests run.

`test:db:local` uses `tests/db/supabase-shim.sql` to stand in for Supabase's
`auth` and `storage` schemas. CI runs the database tests against real Supabase.

## Rules that must not change

From the brief: the child comes first; no percentiles or comparison with other
children; warm words ("Meals", "Keep an eye on", "Josiah's helpers", "Not yet"), using the child's name rather than pronouns;
no alarm red except on delete; AI only drafts and a person always saves; AI
never edits medicines; the Claude API is called only from the server; never use
real patient data in development or tests.

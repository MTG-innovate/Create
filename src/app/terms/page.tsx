import type { Metadata } from "next";
import Link from "next/link";
import { PLUS } from "@/lib/billing";
import { contactEmail } from "@/lib/contact";

export const metadata: Metadata = { title: "Terms · Josiah Care" };

export default function TermsPage() {
  const email = contactEmail();
  return (
    <main className="band">
      <article className="inner stack prose">
        <section>
          <p className="eyebrow">Josiah Care</p>
          <h1>Terms</h1>
          <p className="muted">Pilot version, December 2026. Thank you for helping us build Josiah Care.</p>
        </section>

        <section className="card pad">
          <h2>Free and Josiah Care Plus</h2>
          <ul>
            <li>
              Josiah Care Free is free forever. It includes visits, the diary, medicines and the Medicines today checklist, the
              emergency card, and the owner plus one more person.
            </li>
            <li>
              Josiah Care Plus costs {PLUS.monthly} a month or {PLUS.yearly} a year, plus any sales tax. Everything is free through
              {" "}{PLUS.freeThrough}, and Plus begins {PLUS.begins}.
            </li>
            <li>
              <b>Plus renews automatically</b> each month or year, on the card you gave, until you cancel. We show the price and the
              renewal date in Settings, under Your plan.
            </li>
            <li>
              <b>Cancel any time</b> in Settings, under Your plan, in a few taps. Plus stays until the end of the month or year you
              paid for, then the Care Circle moves to Free. We do not refund part of a month or year, except where the law says we
              must.
            </li>
            <li>Moving to Free never deletes anything. Everything saved is kept, and the Plus features come back if you start Plus again.</li>
            <li>If we change the price, we will tell owners at least 30 days ahead, and you can cancel before it applies.</li>
            <li>Payments are handled by Stripe. Josiah Care never sees or stores card numbers.</li>
            <li>We may ask how it is going. Answering is always up to you.</li>
          </ul>
        </section>

        <section className="card pad">
          <h2>Not medical advice</h2>
          <ul>
            <li>Josiah Care helps a Care Circle stay organized. It does not give medical advice. Follow your care team.</li>
            <li>In an emergency, call 911.</li>
            <li>When Claude drafts from a text or a summary, the draft can be wrong. Check it before you tap Save. Claude never changes medicines or doses.</li>
            <li>Reminders can be late or missed, for example when a phone is off. Do not rely on them alone for medicines or feeds.</li>
          </ul>
        </section>

        <section className="card pad">
          <h2>Your Care Circle</h2>
          <ul>
            <li>What you add is yours. You let us store it and show it to the people in your Care Circle, so the app can work.</li>
            <li>The owner decides who is invited and what each person can see and change.</li>
            <li>Add only information you are allowed to share, and keep your email account safe, since it is how you sign in.</li>
          </ul>
        </section>

        <section className="card pad">
          <h2>The fine print</h2>
          <ul>
            <li>Josiah Care is offered as it is, without promises that it will always be available or free of mistakes.</li>
            <li>We may pause an account that is used to harm others or the service.</li>
            <li>
              How we handle information is on the <Link href="/privacy">privacy page</Link>.
            </li>
          </ul>
          {email ? (
            <p>
              Questions? Write to <a href={`mailto:${email}`}>{email}</a>.
            </p>
          ) : null}
        </section>

        <p className="small">
          <Link href="/privacy">Privacy</Link> · <Link href="/">Josiah Care</Link>
        </p>
      </article>
    </main>
  );
}

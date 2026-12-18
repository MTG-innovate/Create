import Link from "next/link";
import { PLUS } from "@/lib/billing";
import { redirect } from "next/navigation";
import { LegalLinks } from "@/components/legal-links";
import { getMyFamilies, getUser } from "@/lib/session";
import styles from "./start.module.css";

// The front page for anyone not signed in: what Josiah Care is, who it is
// for, and what it costs. Signed-in people go straight to their Care Circle.

const FEATURES = [
  { title: "Your Care Circle", text: "Invite grandparents, a home nurse or a therapist. You choose exactly what each person can see." },
  { title: "Medicines today", text: "Each dose to tick off, with who gave it and when, so no one has to ask." },
  { title: "Visits and reminders", text: "Every appointment in one week view, with a gentle reminder on your phone." },
  { title: "Nurse notes, sorted", text: "Paste a nurse’s text or say what the doctor said. It fills in for you to check." },
  { title: "Emergency card", text: "Allergies, medicines, equipment and doctors on one page, ready for the ER." },
  { title: "Progress that’s theirs", text: "Weight and wins measured against your little one, never against charts." },
];

export default async function Start() {
  if (await getUser()) {
    const families = await getMyFamilies();
    redirect(families.length ? `/f/${families[0].id}` : "/welcome");
  }

  return (
    <main className="band">
      <div className="inner stack">
        <section className={`card pad ${styles.hero}`}>
          <p className="eyebrow">Josiah Care</p>
          <h1>No one should carry care alone.</h1>
          <p>
            One shared place for your little one&rsquo;s care after the NICU: visits, medicines, feeds, nurse notes, and
            everyone who helps.
          </p>
          <div className="actions">
            <Link className="btn primary" href="/sign-in">
              Start free
            </Link>
            <Link className="btn" href="/sign-in">
              Sign in
            </Link>
          </div>
        </section>

        <section className="card pad">
          <p className="eyebrow">Why it exists</p>
          <h2>Named for Josiah</h2>
          <p>
            Josiah came home from the NICU, and his mom carried the appointments, the medicines, the feeds, the nurse&rsquo;s
            texts and the ER trips mostly on her own. His grandmother built Josiah Care so his whole circle could share the
            load, and so other families would not have to carry it alone either.
          </p>
        </section>

        <section>
          <h2>What it does</h2>
          <ul className={styles.features}>
            {FEATURES.map((f) => (
              <li key={f.title} className="card pad">
                <h3>{f.title}</h3>
                <p className="muted">{f.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2>Pricing</h2>
          <div className={styles.plans}>
            <div className="card pad">
              <h3>Free</h3>
              <p className={styles.price}>$0</p>
              <p className="muted">
                Visits, feeds, diapers, sleep, the diary, the Medicines today checklist and the emergency card, for you and one more
                person. Free forever.
              </p>
            </div>
            <div className={`card pad ${styles.plus}`}>
              <h3>{PLUS.name}</h3>
              <p className={styles.price}>
                {PLUS.monthly}
                <span className="muted small"> a month, or {PLUS.yearly} a year</span>
              </p>
              <p className="muted">
                Everything in Free, plus your whole Care Circle, nurse texts and visit summaries sorted for you, reminders on every
                phone, visit sheets, and the journey with weight and wins.
              </p>
            </div>
          </div>
          <p className="small" style={{ marginTop: 12 }}>
            <b>Everything is free through December 31.</b> Josiah Care Plus begins January 1, 2027. Cancel any time.
          </p>
        </section>

        <div className="actions" style={{ justifyContent: "center" }}>
          <Link className="btn primary" href="/sign-in">
            Start free
          </Link>
        </div>

        <p className="muted small" style={{ textAlign: "center" }}>
          Josiah Care helps your family stay organized. It is not medical advice. Follow your care team, and call 911 in
          an emergency.
        </p>
        <LegalLinks />
      </div>
    </main>
  );
}

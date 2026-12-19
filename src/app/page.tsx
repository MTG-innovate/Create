import Link from "next/link";
import { PLUS } from "@/lib/billing";
import { redirect } from "next/navigation";
import { Encouragement } from "@/components/home/encouragement";
import { LegalLinks } from "@/components/legal-links";
import { LineIcon } from "@/components/row-link";
import { todayIn } from "@/lib/dates";
import { getMyFamilies, getUser } from "@/lib/session";
import styles from "./start.module.css";

// The front page for anyone not signed in: what Josiah Care is, who it is
// for, and what it costs. Signed-in people go straight to their Care Circle.

const FEATURES = [
  { icon: "people", title: "Your Care Circle", text: "Invite grandparents, a home nurse or a therapist. You choose exactly what each person can see." },
  { icon: "pill", title: "Medicines today", text: "Each dose to tick off, with who gave it and when, so no one has to ask." },
  { icon: "calendar", title: "Visits and reminders", text: "Every appointment in one week view, with a reminder on each person\u2019s phone." },
  { icon: "note", title: "Nurse notes, sorted", text: "Paste a nurse\u2019s text or a visit summary. It fills in for a person to check and save." },
  { icon: "shield", title: "Emergency card", text: "Allergies, medicines, equipment and doctors on one page, ready for a sitter or the ER." },
  { icon: "star", title: "Progress that\u2019s their own", text: "Weight and wins measured against the child\u2019s own path, never against charts." },
];

// The people in a Care Circle, drawn as a ring around the child: Mom, Dad,
// Grandma, the nurse, the therapist and a friend.
const RING = [
  { x: 110, y: 19, l: "M", c: "var(--accent)" },
  { x: 158, y: 47, l: "D", c: "var(--blue)" },
  { x: 158, y: 103, l: "G", c: "var(--honey)" },
  { x: 110, y: 131, l: "N", c: "var(--accent)" },
  { x: 62, y: 103, l: "T", c: "var(--blue)" },
  { x: 62, y: 47, l: "F", c: "var(--honey)" },
];

function CircleArt() {
  return (
    <svg className={styles.ring} viewBox="0 0 220 150" role="img" aria-label="A Care Circle: family, a nurse, a therapist and a friend around one child">
      <circle cx="110" cy="75" r="56" fill="none" style={{ stroke: "var(--accent)" }} strokeOpacity=".45" strokeWidth="3" strokeDasharray="2 7" strokeLinecap="round" />
      <circle cx="110" cy="75" r="26" style={{ fill: "var(--honey-soft)" }} />
      <path d="M110 88c-9-6.5-13-11-13-16 0-3.6 2.8-6.5 6.3-6.5 2.6 0 4.8 1.5 6.7 3.8 1.9-2.3 4.1-3.8 6.7-3.8 3.5 0 6.3 2.9 6.3 6.5 0 5-4 9.5-13 16Z" style={{ fill: "var(--honey)" }} />
      {RING.map((p) => (
        <g key={p.l}>
          <circle cx={p.x} cy={p.y} r="15" style={{ fill: p.c }} />
          <text x={p.x} y={p.y + 5} textAnchor="middle" fontSize="13" fontWeight="800" style={{ fill: p.c === "var(--honey)" ? "#2A1E10" : "#fff", fontFamily: "var(--display)" }}>
            {p.l}
          </text>
        </g>
      ))}
    </svg>
  );
}

export default async function Start() {
  if (await getUser()) {
    const families = await getMyFamilies();
    redirect(families.length ? `/f/${families[0].id}` : "/welcome");
  }

  return (
    <main className="band">
      <div className="inner stack">
        <header className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the app's own icon, already sized */}
          <img src="/icon-192.png" alt="" width={40} height={40} />
          <span>Josiah Care</span>
        </header>

        <section className={`card pad ${styles.hero}`}>
          <CircleArt />
          <p className={styles.for}>For families of NICU graduates and children with complex care at home</p>
          <h1>Everyone caring for your child, on the same page.</h1>
          <p>
            Parents, grandparents, home nurses and therapists share one place for visits, medicines, feeds and notes, so nothing
            gets missed between shifts.
          </p>
          <div className="actions" style={{ justifyContent: "center" }}>
            <Link className="btn primary" href="/sign-in">
              Start free
            </Link>
            <Link className="btn" href="/sign-in">
              Sign in
            </Link>
          </div>
        </section>

        <Encouragement
          style="scripture"
          today={todayIn("America/New_York")}
          name=""
          courage="You are not doing this alone. Someone in your circle is holding you up today."
        />

        <section>
          <h2>What it does</h2>
          <ul className={`card list ${styles.features}`}>
            {FEATURES.map((f) => (
              <li key={f.title} className="row">
                <LineIcon name={f.icon} />
                <span className="main">
                  <h3 className="title">{f.title}</h3>
                  <span className="sub">{f.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card pad">
          <p className="eyebrow">Our story</p>
          <h2>Named for Josiah</h2>
          <p>
            Josiah came home from the NICU, and his mom carried the appointments, the medicines, the feeds, the nurse&rsquo;s
            texts and the ER trips mostly on her own. His grandmother built Josiah Care so his whole circle could share the
            load, and so other families would not have to carry it alone either.
          </p>
          <p className={styles.meaning}>
            Josiah means <i>the Lord supports</i>. That&rsquo;s what a Care Circle does: the people around a child, holding each
            other up.
          </p>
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

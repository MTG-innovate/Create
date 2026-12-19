import { fmtTime } from "@/lib/dates";
import { MOMENTS, type Moment } from "@/lib/moments";
import styles from "./home.module.css";

/**
 * "Josiah's circle is with you": the first letters of the people in the Care
 * Circle, and the latest thing someone else added today, so no one feels alone.
 */
export function CircleWithYou({ name, people, latest, by }: { name: string; people: string[]; latest: Moment | null; by: string | null }) {
  if (people.length < 2) return null;
  const shown = people.slice(0, 3);
  const more = people.length - shown.length;
  return (
    <section className={`card ${styles.circle}`}>
      <span className={styles.faces} aria-hidden="true">
        {shown.map((p, i) => (
          <span key={i}>{p.trim()[0]?.toUpperCase() ?? "♡"}</span>
        ))}
        {more > 0 ? <span>+{more}</span> : null}
      </span>
      <span className="main" style={{ flex: 1, minWidth: 0 }}>
        <span className="title" style={{ display: "block", fontWeight: 700 }}>
          {name}&rsquo;s circle is with you.
        </span>
        <span className="muted small">
          {latest && by
            ? `${by === "you" ? "You" : by} ${latest.type === "medicine_given" ? "gave a dose" : `logged a ${MOMENTS[latest.type].label.toLowerCase()}`}${latest.time ? ` at ${fmtTime(latest.time)}` : ""}.`
            : `${people.length} people are caring for ${name} together.`}
        </span>
      </span>
    </section>
  );
}

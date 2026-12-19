import { LineIcon } from "@/components/row-link";
import { encouragement } from "@/lib/daily-words";
import styles from "./home.module.css";

/** "Today's encouragement": Scripture or words of encouragement, as the family chose in Settings. */
export function Encouragement({ style, today, name, courage }: { style: "scripture" | "gentle"; today: string; name: string; courage?: string }) {
  const words = encouragement(style, today, name);
  return (
    <section className={styles.encourage} aria-labelledby="encourage-head">
      <h2 id="encourage-head" className={styles.encourageHead}>
        <LineIcon name="sun" className={styles.sun} />
        Today&rsquo;s encouragement
      </h2>
      <figure style={{ margin: 0 }}>
        <blockquote className={styles.quote} style={{ margin: 0 }}>
          {words.reference ? `\u201C${words.text}\u201D` : words.text}
        </blockquote>
        {words.reference ? <figcaption className={styles.ref}>{words.reference}</figcaption> : null}
      </figure>
      {courage ? <p className={styles.courage}>{courage}</p> : null}
    </section>
  );
}

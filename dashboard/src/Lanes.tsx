/* A swimlane, after FinLens's: one row per person, one column per step, with
   the minutes, the waits and the pains on the steps. A CSS grid, not React
   Flow: the steps never branch, and a grid reads on a phone as a list. */
import { Fragment } from "react";
import { RiTimeLine } from "@remixicon/react";
import { Portrait } from "./Portrait";
import { minutesBy, PEOPLE, type Actor, type Job, type Step } from "./story";

const ORDER: Actor[] = ["mia", "firstline", "lars", "jonas", "petra"];

type Names = NonNullable<Job["names"]>;

function nameOf(who: Actor, names?: Names): { name: string; role: string } {
  const own = names?.[who];
  if (own) return own;
  if (who === "firstline") return { name: "FirstLine", role: "The agent" };
  const p = PEOPLE.find((x) => x.id === who);
  return { name: p?.name ?? who, role: p?.role.split(",")[0] ?? "" };
}

function cardClass(s: Step): string {
  const parts = ["lane-card"];
  if (s.who === "firstline") parts.push("machine");
  if (s.decides) parts.push("decides");
  if (s.sometimes) parts.push("sometimes");
  return parts.join(" ");
}

function Card({
  s,
  named,
  names,
}: Readonly<{ s: Step; named?: boolean; names?: Names }>) {
  const machine = s.who === "firstline";
  return (
    <div className={cardClass(s)}>
      {s.wait && (
        <span className="lane-wait">
          <RiTimeLine size={12} aria-hidden="true" /> waits {s.wait}
        </span>
      )}
      <span className="lane-text">
        {named && <b>{nameOf(s.who, names).name}: </b>}
        {s.text}
      </span>
      <span className="lane-meta">
        <b>
          {machine ? "seconds" : s.min !== undefined && `${String(s.min)} min`}
        </b>
        {s.decides && <small>decides</small>}
        {s.sometimes && <small>{s.sometimes}</small>}
      </span>
      {s.pain && <span className="lane-pain">{s.pain}</span>}
    </div>
  );
}

/** The steps of one job, by person. */
export function Lanes({
  steps,
  label,
  names,
}: Readonly<{ steps: Step[]; label: string; names?: Names }>) {
  const actors = ORDER.filter((a) => steps.some((s) => s.who === a));
  return (
    <div className="lanes">
      <div
        className="lanes-grid"
        aria-label={label}
        role="group"
        style={{
          gridTemplateColumns: `8.5rem repeat(${String(steps.length)}, minmax(0, 1fr))`,
        }}
      >
        {actors.map((a, row) => (
          <Fragment key={a}>
            <div
              className="lane-who"
              style={{ gridRow: row + 1, gridColumn: 1 }}
            >
              <Portrait who={a} size={32} />
              <span>
                <b>{nameOf(a, names).name}</b>
                <small>{nameOf(a, names).role}</small>
              </span>
            </div>
            <div
              className="lane-band"
              style={{
                gridRow: row + 1,
                gridColumn: `2 / span ${String(steps.length)}`,
              }}
            />
          </Fragment>
        ))}
        {steps.map((s, i) => (
          <div
            key={s.text}
            className="lane-cell"
            style={{ gridRow: actors.indexOf(s.who) + 1, gridColumn: i + 2 }}
          >
            <Card s={s} />
          </div>
        ))}
      </div>
      <ol className="lanes-list" aria-label={label}>
        {steps.map((s) => (
          <li key={s.text}>
            <Portrait who={s.who} size={28} />
            <Card s={s} named names={names} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** "45 min", "4 h", "3 h 15 min". */
function duration(min: number): string {
  if (min < 60) return `${String(min)} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${String(h)} h ${String(m)} min` : `${String(h)} h`;
}

/** Each person's hands-on time and the time until it's solved: today's, or
 * today's against FirstLine's with what it saves. */
export function LaneTotals({
  job,
  side,
}: Readonly<{ job: Job; side: "today" | "with" }>) {
  const people = ORDER.filter(
    (a) =>
      a !== "firstline" && minutesBy(job.today, a) + minutesBy(job.with, a) > 0,
  );
  return (
    <dl className={`lane-totals lane-totals-${side}`}>
      {people.map((a) => {
        const before = minutesBy(job.today, a);
        const after = minutesBy(job.with, a);
        return (
          <div key={a}>
            <dt>{nameOf(a, job.names).name}, hands-on</dt>
            {side === "today" ? (
              <dd>{duration(before)}</dd>
            ) : (
              <dd>
                <s>{duration(before)}</s> {duration(after)}
                {before > after && (
                  <small className="lane-saved">
                    −{duration(before - after)}
                  </small>
                )}
              </dd>
            )}
          </div>
        );
      })}
      <div>
        <dt>Until it&apos;s solved</dt>
        <dd>{side === "today" ? job.leadToday : job.leadWith}</dd>
      </div>
    </dl>
  );
}

const KEYS = {
  today: [
    ["k-wait", "Waiting"],
    ["k-pain", "What it costs"],
  ],
  with: [
    ["k-machine", "FirstLine, in seconds"],
    ["k-decides", "A person decides"],
    ["k-sometimes", "Only sometimes"],
  ],
} as const;

/** What the cards' colours and lines mean. */
export function LaneLegend({ which }: Readonly<{ which: keyof typeof KEYS }>) {
  return (
    <ul className="lane-legend" aria-label="Key">
      {KEYS[which].map(([k, text]) => (
        <li key={k}>
          <i className={k} /> {text}
        </li>
      ))}
    </ul>
  );
}

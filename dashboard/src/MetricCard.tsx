/* A figure with the tickets behind it, after Kokonut UI's "Metric Card" (MIT,
   kokonutui.com): the number, then a bar per ticket that a pointer or the arrow
   keys scrub to read one ticket's value in place of the total. A batch is a
   handful of tickets, not a time series, so each is a bar, not a point on a
   line. */
import { useState, type KeyboardEvent } from "react";

export interface MetricPoint {
  /** The ticket it belongs to. */
  id: string;
  value: number;
  /** The value as the card shows it, such as "0.8 s". */
  text: string;
  /** A tone for the bar, such as a review's verdict. */
  tone?: string;
}

const STEPS: Record<string, (at: number, last: number) => number> = {
  ArrowLeft: (at) => at - 1,
  ArrowRight: (at) => at + 1,
  Home: () => 0,
  End: (_, last) => last,
};

export function MetricCard(
  props: Readonly<{
    label: string;
    value: string;
    points: MetricPoint[];
    /** What a reader learns from the bars, for a screen reader. */
    hint: string;
  }>,
) {
  const { points } = props;
  const [at, setAt] = useState<number>();
  const last = points.length - 1;
  const read = at === undefined ? undefined : points.at(at);
  const count = `${points.length.toString()} ${points.length === 1 ? "ticket" : "tickets"}`;
  const top = Math.max(...points.map((p) => p.value), 0) || 1;

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      setAt(undefined);
      return;
    }
    const step = STEPS[event.key] as
      ((at: number, last: number) => number) | undefined;
    if (!step || last < 0) return;
    event.preventDefault();
    setAt(Math.min(Math.max(step(at ?? last, last), 0), last));
  };

  return (
    <div className="metric">
      <dt>{props.label}</dt>
      <dd>
        <span className="metric-value">{read ? read.text : props.value}</span>
        {points.length > 0 && (
          <span className="metric-read" aria-hidden="true">
            {read ? read.id : count}
          </span>
        )}
        {points.length > 0 && (
          <div
            className="metric-bars"
            role="slider"
            tabIndex={0}
            aria-label={`${props.label}, ticket by ticket. ${props.hint}`}
            aria-valuemin={1}
            aria-valuemax={points.length}
            aria-valuenow={(at ?? last) + 1}
            aria-valuetext={
              read ? `${read.id}: ${read.text}` : `${props.value} over ${count}`
            }
            onKeyDown={onKey}
            onPointerLeave={() => {
              setAt(undefined);
            }}
            onBlur={() => {
              setAt(undefined);
            }}
          >
            {points.map((point, i) => (
              <span
                key={point.id}
                className={[
                  "metric-bar",
                  point.tone ?? "",
                  i === at ? "on" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                style={{
                  height: `${Math.max((point.value / top) * 100, 8).toString()}%`,
                }}
                onPointerEnter={() => {
                  setAt(i);
                }}
              />
            ))}
          </div>
        )}
      </dd>
    </div>
  );
}

/* The break-even chart: what FirstLine has given back and what it has cost,
   month by month, at the reader's numbers. Two lines on one axis in francs; the
   gap after they cross is shaded as the net. Hover reads any month, and a table
   gives the same numbers without the chart. */
import { useState, type PointerEvent } from "react";
import { linearTicks } from "./benchmark";
import { yearly } from "./format";
import type { BreakEven } from "./roi";
import { useNarrow } from "./useNarrow";

/** The canvas: narrower on a phone, so its text stays readable when it scales. */
const WIDE = {
  W: 720,
  H: 300,
  every: 6,
  pad: { left: 64, right: 96, top: 16, bottom: 36 },
};
const PHONE = {
  W: 400,
  H: 280,
  every: 12,
  pad: { left: 56, right: 78, top: 16, bottom: 36 },
};

/** "CHF 120k", short for an axis. */
function short(v: number): string {
  if (Math.abs(v) >= 1e6) return `CHF ${(v / 1e6).toFixed(1)}m`;
  if (Math.abs(v) >= 1e3) return `CHF ${Math.round(v / 1e3).toString()}k`;
  return `CHF ${Math.round(v).toString()}`;
}

function path(points: [number, number][]): string {
  return points
    .map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join("");
}

export function BreakEvenChart({ b }: Readonly<{ b: BreakEven }>) {
  const [hover, setHover] = useState<number | null>(null);
  const { W, H, every, pad: PAD } = useNarrow() ? PHONE : WIDE;
  const last = b.months[b.months.length - 1];
  const top = Math.max(last.value, last.cost, b.upfront) * 1.08;
  const ticksY = linearTicks(0, top);
  const ticksX = b.months
    .filter((m) => m.month % every === 0)
    .map((m) => m.month);
  const X = (month: number) =>
    PAD.left + (month / last.month) * (W - PAD.left - PAD.right);
  const Y = (v: number) =>
    H - PAD.bottom - (v / top) * (H - PAD.top - PAD.bottom);
  const costAt = (month: number) =>
    b.upfront + (month * (last.cost - b.upfront)) / last.month;
  const value = b.months.map((m): [number, number] => [X(m.month), Y(m.value)]);
  const cost = b.months.map((m): [number, number] => [X(m.month), Y(m.cost)]);
  const ahead = b.months.filter((m) => m.value >= m.cost);
  const gain =
    b.month === null || ahead.length === 0
      ? null
      : path([
          [X(b.month), Y(costAt(b.month))],
          ...ahead.map((m): [number, number] => [X(m.month), Y(m.value)]),
          ...[...ahead]
            .reverse()
            .map((m): [number, number] => [X(m.month), Y(m.cost)]),
        ]) + "Z";
  const shown = hover === null ? null : b.months[hover];
  const move = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (!box?.width) return;
    const x = ((event.clientX - box.left) / box.width) * W;
    const month = Math.round(
      ((x - PAD.left) / (W - PAD.left - PAD.right)) * last.month,
    );
    setHover(Math.min(last.month, Math.max(0, month)));
  };
  return (
    <div className="breakeven">
      <svg
        viewBox={`0 0 ${W.toString()} ${H.toString()}`}
        role="img"
        aria-label={
          b.month === null
            ? `Value stays under cost for all ${last.month.toString()} months`
            : `Value overtakes cost in month ${b.month.toString()}`
        }
      >
        {ticksY.map((t) => (
          <g key={t}>
            <line
              className="be-grid"
              x1={PAD.left}
              x2={W - PAD.right}
              y1={Y(t)}
              y2={Y(t)}
            />
            <text className="be-tick" x={PAD.left - 8} y={Y(t) + 4}>
              {short(t)}
            </text>
          </g>
        ))}
        {ticksX.map((t) => (
          <text
            key={t}
            className="be-tick be-tick-x"
            x={X(t)}
            y={H - PAD.bottom + 18}
          >
            {t === 0 ? "Go-live" : `Month ${t.toString()}`}
          </text>
        ))}
        {gain && <path className="be-gain" d={gain} />}
        <path className="be-line be-cost" d={path(cost)} />
        <path className="be-line be-value" d={path(value)} />
        <text className="be-end" x={W - PAD.right + 8} y={Y(last.cost) + 4}>
          Spent
        </text>
        <text
          className="be-end"
          x={W - PAD.right + 8}
          y={
            Y(last.value) +
            (Math.abs(Y(last.value) - Y(last.cost)) < 14 ? 16 : 4)
          }
        >
          Given back
        </text>
        {b.month !== null && (
          <g className="be-cross">
            <line
              x1={X(b.month)}
              x2={X(b.month)}
              y1={PAD.top}
              y2={H - PAD.bottom}
            />
            <circle cx={X(b.month)} cy={Y(costAt(b.month))} r={5} />
            <text x={X(b.month) + 8} y={PAD.top + 12}>
              Pays back in month {Math.ceil(b.month).toString()}
            </text>
          </g>
        )}
        {shown && (
          <g className="be-hover" aria-hidden="true">
            <line
              x1={X(shown.month)}
              x2={X(shown.month)}
              y1={PAD.top}
              y2={H - PAD.bottom}
            />
            <circle
              className="be-value"
              cx={X(shown.month)}
              cy={Y(shown.value)}
              r={4}
            />
            <circle
              className="be-cost"
              cx={X(shown.month)}
              cy={Y(shown.cost)}
              r={4}
            />
          </g>
        )}
        <rect
          className="be-hit"
          x={PAD.left}
          y={PAD.top}
          width={W - PAD.left - PAD.right}
          height={H - PAD.top - PAD.bottom}
          onPointerMove={move}
          onPointerLeave={() => {
            setHover(null);
          }}
        />
      </svg>
      {shown && (
        <p
          className="be-tip"
          style={{ left: `${((X(shown.month) / W) * 100).toFixed(1)}%` }}
        >
          <b>
            {shown.month === 0 ? "Go-live" : `Month ${shown.month.toString()}`}
          </b>
          <span>
            <i className="be-key be-value" /> Given back {yearly(shown.value)}
          </span>
          <span>
            <i className="be-key be-cost" /> Spent {yearly(shown.cost)}
          </span>
          <span>Net {yearly(shown.value - shown.cost)}</span>
        </p>
      )}
      <ul className="be-legend" aria-label="Lines">
        <li>
          <i className="be-key be-value" /> Given back so far
        </li>
        <li>
          <i className="be-key be-cost" /> Spent so far, the integration up
          front
        </li>
      </ul>
      <details className="be-table">
        <summary>The numbers, every six months</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Given back</th>
              <th scope="col">Spent</th>
              <th scope="col">Net</th>
            </tr>
          </thead>
          <tbody>
            {b.months
              .filter((m) => m.month % 6 === 0)
              .map((m) => (
                <tr key={m.month}>
                  <th scope="row">{m.month}</th>
                  <td>{yearly(m.value)}</td>
                  <td>{yearly(m.cost)}</td>
                  <td>{yearly(m.value - m.cost)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

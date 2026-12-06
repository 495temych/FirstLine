import { useState } from "react";
import { linearTicks, placeLabels } from "./benchmark";
import { percent } from "./format";
import { MEASURES, median, type Measure, type Scored } from "./modelScores";

type Axis = Exclude<Measure, "quality">;

/** Quality against one other measure, with the quadrant worth a look. */
export function TradeOff({
  rows,
  colour,
}: Readonly<{ rows: Scored[]; colour: (lab: string) => string }>) {
  const [axis, setAxis] = useState<Axis>("cost");
  const [hidden, setHidden] = useState<string[]>([]);
  const all = rows.filter((r) => r.quality !== null && r[axis] !== null);
  const shown = all.filter((r) => !hidden.includes(r.model));
  const width = 720;
  const height = 400;
  const pad = { left: 56, right: 20, top: 16, bottom: 52 };
  const xs = shown.map((r) => r[axis] ?? 0);
  const qs = shown.map((r) => r.quality ?? 0);
  const log = axis === "cost";
  const positive = xs.filter((v) => v > 0);
  const floor = positive.length ? Math.min(...positive) / 2 : 0.01;
  const tx = (v: number) => (log ? Math.log10(Math.max(v, floor)) : v);
  const xLo = log ? tx(floor) : 0;
  const xHi =
    Math.max(...xs.map(tx), xLo + 1e-9) * (log ? 1 : 1.1) + (log ? 0.2 : 0);
  const yLo = Math.max(0, Math.floor((Math.min(...qs, 1) - 0.05) * 20) / 20);
  const X = (v: number) =>
    pad.left + ((tx(v) - xLo) / (xHi - xLo)) * (width - pad.left - pad.right);
  const Y = (q: number) =>
    height -
    pad.bottom -
    ((q - yLo) / (1 - yLo)) * (height - pad.top - pad.bottom);
  const midX = median(xs);
  const midQ = median(qs);
  const ticksY = linearTicks(yLo, 1);
  const ticksX = log
    ? [0.01, 0.1, 1, 10, 100, 1000].filter((t) => tx(t) >= xLo && tx(t) <= xHi)
    : linearTicks(0, xHi);
  const dots = shown.map((r) => ({ x: X(r[axis] ?? 0), y: Y(r.quality ?? 0) }));
  const spots = placeLabels(
    shown.map((r, i) => ({ ...dots[i], text: r.label })),
    dots,
    {
      left: pad.left,
      right: width - pad.right,
      top: pad.top,
      bottom: height - pad.bottom,
    },
  );
  const tick = (v: number) => {
    if (axis === "safety") return percent(v);
    if (axis === "speed") return `${v.toString()} s`;
    return v.toString();
  };
  return (
    <section className="fd-card fd-tradeoff" aria-labelledby="tradeoff">
      <header className="fd-card-head">
        <h3 id="tradeoff">Trade-off chart</h3>
        <label className="fd-select">
          Compare quality against
          <select
            value={axis}
            onChange={(event) => {
              setAxis(event.target.value as Axis);
            }}
          >
            {(["cost", "safety", "speed"] as const).map((a) => (
              <option key={a} value={a}>
                {MEASURES[a].title}
              </option>
            ))}
          </select>
        </label>
      </header>
      {all.length === 0 ? (
        <p className="fd-empty">
          No model has both a desk run and a{" "}
          {MEASURES[axis].title.toLowerCase()} measure yet.
        </p>
      ) : (
        <div className="fd-tradeoff-body">
          <svg
            viewBox={`0 0 ${width.toString()} ${height.toString()}`}
            role="img"
            aria-label={`Quality against ${MEASURES[axis].title.toLowerCase()}, ${shown.length.toString()} models`}
          >
            {midX !== null && midQ !== null && (
              <g>
                <rect
                  className="fd-quadrant"
                  x={pad.left}
                  y={pad.top}
                  width={Math.max(X(midX) - pad.left, 0)}
                  height={Math.max(Y(midQ) - pad.top, 0)}
                />
                <text
                  className="fd-quadrant-label"
                  x={pad.left + 10}
                  y={pad.top + 20}
                >
                  Most attractive quadrant
                </text>
              </g>
            )}
            {ticksY.map((t) => (
              <g key={`y${t.toString()}`}>
                <line
                  className="fd-grid"
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={Y(t)}
                  y2={Y(t)}
                />
                <text
                  className="fd-axis"
                  x={pad.left - 8}
                  y={Y(t) + 4}
                  textAnchor="end"
                >
                  {t.toFixed(2)}
                </text>
              </g>
            ))}
            {ticksX.map((t) => (
              <text
                key={`x${t.toString()}`}
                className="fd-axis"
                x={X(t)}
                y={height - pad.bottom + 18}
                textAnchor="middle"
              >
                {tick(t)}
              </text>
            ))}
            <text
              className="fd-axis-title"
              x={(width + pad.left) / 2}
              y={height - 10}
              textAnchor="middle"
            >
              {MEASURES[axis].title} ({MEASURES[axis].unit};{" "}
              {MEASURES[axis].better} is better)
              {log ? ", log scale" : ""}
            </text>
            <text
              className="fd-axis-title"
              transform={`translate(14 ${((height - pad.bottom + pad.top) / 2).toString()}) rotate(-90)`}
              textAnchor="middle"
            >
              Quality (higher is better)
            </text>
            {shown.map((r, i) => (
              <g key={r.model}>
                <circle
                  cx={dots[i].x}
                  cy={dots[i].y}
                  r={6}
                  fill={colour(r.maker)}
                />
                <text
                  className="fd-point"
                  x={spots[i].x}
                  y={spots[i].y}
                  textAnchor={spots[i].anchor}
                >
                  {r.label}
                </text>
              </g>
            ))}
          </svg>
          <fieldset className="fd-legend">
            <legend className="sr-only">Models shown</legend>
            {all.map((r) => (
              <label key={r.model}>
                <input
                  type="checkbox"
                  checked={!hidden.includes(r.model)}
                  onChange={() => {
                    setHidden(
                      hidden.includes(r.model)
                        ? hidden.filter((m) => m !== r.model)
                        : [...hidden, r.model],
                    );
                  }}
                />
                <span
                  className="fd-swatch"
                  style={{ background: colour(r.maker) }}
                />
                {r.label}
              </label>
            ))}
          </fieldset>
        </div>
      )}
      <p className="caption">
        The shaded corner holds models better than the middle model on both
        measures.
        {log && " A model with no token bill sits at the left edge."}
      </p>
    </section>
  );
}

import { useState } from "react";
import { RiTrophyFill } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { Compare } from "./CompareModels";
import {
  bestOf,
  MEASURES,
  ORDER,
  ranked,
  seriesOf,
  show,
  type Measure,
  type Scored,
} from "./modelScores";
import { TradeOff } from "./TradeOff";

const TOP = 5;

function served(row: Scored) {
  const s = row.entry.serving;
  if (!s || s.lab === "local") return "Owner's own PC";
  const where = s.region === "unconfirmed" ? "region unconfirmed" : s.region;
  return `${s.provider ?? s.lab}, ${where}`;
}

/** One measure's five best models as bars, as Foundry draws its leaderboard. */
function BarCard({
  rows,
  measure,
  colour,
}: Readonly<{
  rows: Scored[];
  measure: Measure;
  colour: (lab: string) => string;
}>) {
  const m = MEASURES[measure];
  const top = ranked(rows, measure).slice(0, TOP);
  const max = Math.max(...top.map((r) => r[measure] ?? 0), 1e-9);
  const width = 300;
  const height = 230;
  const base = 150;
  const slot = width / TOP;
  return (
    <figure className="fd-card fd-bars">
      <figcaption>
        <h3>{m.title}</h3>
        <p>
          {m.unit}; {m.better} is better
        </p>
      </figcaption>
      {top.length === 0 ? (
        <p className="fd-empty">No model has a run for this yet.</p>
      ) : (
        <svg
          viewBox={`0 0 ${width.toString()} ${height.toString()}`}
          role="img"
          aria-label={`${m.title}, best first: ${top.map((r) => r.label + " " + show(measure, r[measure])).join(", ")}`}
        >
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line
              key={f}
              className="fd-grid"
              x1={0}
              x2={width}
              y1={base - f * 120}
              y2={base - f * 120}
            />
          ))}
          {top.map((r, i) => {
            const h = Math.max(((r[measure] ?? 0) / max) * 120, 2);
            const x = i * slot + slot / 2;
            return (
              <g key={r.model}>
                <rect
                  x={x - 12}
                  y={base - h}
                  width={24}
                  height={h}
                  rx={2}
                  fill={colour(r.maker)}
                />
                <text className="fd-value" x={x} y={base - h - 6}>
                  {show(measure, r[measure])}
                </text>
                <text
                  className="fd-tick"
                  transform={`translate(${(x + 4).toString()} ${(base + 10).toString()}) rotate(-50)`}
                >
                  {r.label.length > 18 ? `${r.label.slice(0, 17)}…` : r.label}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </figure>
  );
}

/** Every model, its four measures, and a box to pick it for comparing. */
function Table({
  rows,
  picked,
  setPicked,
}: Readonly<{
  rows: Scored[];
  picked: string[];
  setPicked: (models: string[]) => void;
}>) {
  const [sort, setSort] = useState<Measure>("quality");
  const sorted = [
    ...ranked(rows, sort),
    ...rows.filter((r) => r[sort] === null),
  ];
  const best = (measure: Measure) => bestOf(rows, measure);
  return (
    <div className="table-scroll fd-table-wrap">
      <table className="fd-table">
        <thead>
          <tr>
            <th scope="col" className="fd-check">
              <span className="sr-only">Compare</span>
            </th>
            <th scope="col">Models</th>
            {ORDER.map((m) => (
              <th
                key={m}
                scope="col"
                aria-sort={sort === m ? "descending" : "none"}
              >
                <button
                  type="button"
                  className="fd-sort"
                  onClick={() => {
                    setSort(m);
                  }}
                >
                  {MEASURES[m].title}
                </button>
                <span className="fd-sub">
                  {MEASURES[m].better === "higher"
                    ? "Higher is better"
                    : "Lower is better"}
                </span>
              </th>
            ))}
            <th scope="col">Served from</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => {
            const on = picked.includes(r.model);
            return (
              <tr key={r.model} aria-selected={on}>
                <td className="fd-check">
                  <input
                    type="checkbox"
                    aria-label={`Compare ${r.label}`}
                    checked={on}
                    onChange={() => {
                      setPicked(
                        on
                          ? picked.filter((m) => m !== r.model)
                          : [...picked, r.model],
                      );
                    }}
                  />
                </td>
                <th scope="row">
                  {r.label}
                  {r.sample && <span className="fd-sub"> sample</span>}
                </th>
                {ORDER.map((m) => (
                  <td key={m}>
                    {show(m, r[m])}
                    {r[m] !== null && r[m] === best(m) && (
                      <RiTrophyFill
                        className="fd-trophy"
                        aria-label="Best"
                        role="img"
                      />
                    )}
                  </td>
                ))}
                <td>{served(r)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Foundry's model leaderboard for one workload: four measures as bars, every
 * model in a table to pick from, a trade-off chart, and a side-by-side view. */
export function Leaderboard({ rows }: Readonly<{ rows: Scored[] }>) {
  const [picked, setPicked] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const colour = seriesOf(rows);
  if (comparing && picked.length >= 2) {
    return (
      <Compare
        rows={rows}
        picked={picked}
        setPicked={setPicked}
        back={() => {
          setComparing(false);
        }}
      />
    );
  }
  return (
    <section className="fd-board" aria-labelledby="leaderboard">
      <header className="fd-section-head">
        <h2 id="leaderboard">Model leaderboard</h2>
        <p>
          Quality, safety, speed and cost for each model, from our own test
          sets: quality, speed and cost on desk tickets, safety on policy traps.
        </p>
      </header>
      <div className="fd-bar-grid">
        {ORDER.map((m) => (
          <BarCard key={m} rows={rows} measure={m} colour={colour} />
        ))}
      </div>
      <div className="fd-picker">
        <p>
          <strong>
            {picked.length} {picked.length === 1 ? "model" : "models"} selected:
          </strong>{" "}
          Choose models to compare their measures, serving and cost side by
          side.
        </p>
        <Button
          size="small"
          disabled={picked.length < 2}
          onClick={() => {
            setComparing(true);
          }}
        >
          Compare
        </Button>
      </div>
      <Table rows={rows} picked={picked} setPicked={setPicked} />
      <TradeOff rows={rows} colour={colour} />
    </section>
  );
}

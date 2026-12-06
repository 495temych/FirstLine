import { useEffect, useRef } from "react";
import { RiArrowLeftLine, RiTrophyFill } from "@remixicon/react";
import { Button } from "@/components/base/buttons/button";
import { francs, percent } from "./format";
import {
  bestOf,
  MEASURES,
  ORDER,
  show,
  type Measure,
  type Scored,
} from "./modelScores";

/** Models side by side, each column chosen from a list, as Foundry compares. */
export function Compare({
  rows,
  picked,
  setPicked,
  back,
}: Readonly<{
  rows: Scored[];
  picked: string[];
  setPicked: (models: string[]) => void;
  back: () => void;
}>) {
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, []);
  const cols = picked
    .map((m) => rows.find((r) => r.model === m))
    .filter((r) => r !== undefined);
  const trophy = (measure: Measure, r: Scored) =>
    cols.length > 1 &&
    r[measure] !== null &&
    r[measure] === bestOf(cols, measure);
  const lines: [string, (r: Scored) => string][] = [
    ["Net value a ticket", (r) => (r.value === null ? "–" : francs(r.value))],
    [
      "Unfamiliar problems fully right",
      (r) => (r.unfamiliar === null ? "–" : percent(r.unfamiliar)),
    ],
    ["Security mistakes", (r) => r.security.toString()],
    ["Invalid answers", (r) => r.invalid.toString()],
    ["Desk tickets", (r) => `${r.n.toString()}${r.sample ? ", a sample" : ""}`],
  ];
  const serving: [string, (r: Scored) => string][] = [
    ["Maker", (r) => r.maker],
    ["Provider", (r) => r.entry.serving?.provider ?? r.lab],
    ["Region", (r) => r.entry.serving?.region ?? "own PC"],
    ["Reasoning effort", (r) => r.entry.serving?.effort ?? "–"],
  ];
  return (
    <section ref={top} className="fd-compare" aria-labelledby="compare-title">
      <header className="fd-page-head">
        <button
          type="button"
          className="fd-back"
          aria-label="Back to the leaderboard"
          onClick={back}
        >
          <RiArrowLeftLine aria-hidden="true" />
        </button>
        <h2 id="compare-title">Compare models</h2>
        {cols.length < 4 && (
          <Button
            variant="secondary"
            onClick={() => {
              const next = rows.find((r) => !picked.includes(r.model));
              if (next) setPicked([...picked, next.model]);
            }}
          >
            + Add model
          </Button>
        )}
      </header>
      <div
        className="fd-compare-grid"
        style={{
          gridTemplateColumns: `repeat(${cols.length.toString()}, minmax(14rem, 1fr))`,
        }}
      >
        {cols.map((r, i) => (
          <article
            key={`${r.model}-${i.toString()}`}
            className="fd-compare-col"
          >
            <select
              aria-label={`Model ${(i + 1).toString()}`}
              value={r.model}
              onChange={(event) => {
                setPicked(
                  picked.map((m, j) => (j === i ? event.target.value : m)),
                );
              }}
            >
              {rows.map((o) => (
                <option key={o.model} value={o.model}>
                  {o.label}
                </option>
              ))}
            </select>
            {cols.length > 2 && (
              <button
                type="button"
                className="link"
                onClick={() => {
                  setPicked(picked.filter((_, j) => j !== i));
                }}
              >
                Remove
              </button>
            )}
            <dl>
              <dt className="fd-group">Benchmarks</dt>
              {ORDER.map((m) => (
                <div key={m} className="fd-line">
                  <dt>{MEASURES[m].title}</dt>
                  <dd>
                    {trophy(m, r) && (
                      <RiTrophyFill
                        className="fd-trophy"
                        aria-label="Best"
                        role="img"
                      />
                    )}
                    {show(m, r[m])}
                  </dd>
                </div>
              ))}
              <dt className="fd-group">On our tickets</dt>
              {lines.map(([name, read]) => (
                <div key={name} className="fd-line">
                  <dt>{name}</dt>
                  <dd>{read(r)}</dd>
                </div>
              ))}
              <dt className="fd-group">Serving</dt>
              {serving.map(([name, read]) => (
                <div key={name} className="fd-line">
                  <dt>{name}</dt>
                  <dd>{read(r)}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}

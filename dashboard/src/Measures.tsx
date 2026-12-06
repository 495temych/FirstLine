import { likely } from "./accuracy";
import type { Evaluation } from "./api";
import { pathLabels, percent, rappen, rate, seconds } from "./format";

const f1 = (precision: number | null, recall: number | null) =>
  precision === null || recall === null || precision + recall === 0
    ? null
    : (2 * precision * recall) / (precision + recall);

/** The mean F1 across paths, each path counting the same however rare. */
function macroF1(run: Evaluation) {
  const scores = Object.values(run.per_path)
    .filter((p) => p.n > 0)
    .map((p) => f1(p.precision, p.recall))
    .filter((v): v is number => v !== null);
  return scores.length
    ? scores.reduce((a, b) => a + b, 0) / scores.length
    : null;
}

const fixed = (value: number | null | undefined) =>
  value === null || value === undefined ? "n/a" : value.toFixed(2);

interface Measure {
  name: string;
  value: string;
  means: string;
}

function measures(run: Evaluation): Measure[] {
  const s = run.summary;
  return [
    {
      name: "Path accuracy",
      value: `${percent(s.path_accuracy)}, ${likely(s.path_accuracy, s.path_margin)}`,
      means: "The path alone matches, fix or team aside. 95% range.",
    },
    {
      name: "Cohen's kappa",
      value: fixed(s.kappa),
      means: "Agreement beyond chance. Above 0.8 is strong.",
    },
    {
      name: "Balanced accuracy",
      value: rate(s.balanced_accuracy),
      means: "Rare paths count as much as common ones.",
    },
    {
      name: "Macro F1",
      value: fixed(macroF1(run)),
      means: "Precision and recall, averaged over paths.",
    },
    {
      name: "Right team",
      value: rate(s.team_accuracy),
      means: "Of rightful handovers.",
    },
    {
      name: "Right article found",
      value: percent(s.retrieval_accuracy),
      means: "The right guide was among what it read.",
    },
    {
      name: "Time and cost a ticket",
      value: `${seconds(s.time_per_ticket_sec)}, ${rappen(s.cost_per_ticket_chf)}`,
      means: "Mean, all calls counted.",
    },
  ];
}

/** The classifier's measures for one run, for a reader who wants them: the
 * same decisions as the matrix, read as a labelled classification. */
export function Measures({ run }: Readonly<{ run: Evaluation }>) {
  const paths = Object.keys(run.per_path).filter((p) => run.per_path[p].n > 0);
  return (
    <section className="measures" aria-labelledby="measures">
      <h3 id="measures">Technical measures</h3>
      <dl className="measure-cards">
        {measures(run).map((m) => (
          <div key={m.name}>
            <dt>{m.name}</dt>
            <dd className="measure-value">{m.value}</dd>
            <dd>{m.means}</dd>
          </div>
        ))}
      </dl>
      <div className="table-scroll measure-card">
        <table aria-label="Precision, recall and F1 by path">
          <thead>
            <tr>
              {["Path", "Tickets", "Precision", "Recall", "F1"].map((name) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paths.map((path) => {
              const p = run.per_path[path];
              return (
                <tr key={path}>
                  <th scope="row">{pathLabels[path]}</th>
                  <td>{p.n}</td>
                  <td>{rate(p.precision)}</td>
                  <td>{rate(p.recall)}</td>
                  <td>{fixed(f1(p.precision, p.recall))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="caption">
        Precision: chosen right. Recall: right ones found.
      </p>
    </section>
  );
}

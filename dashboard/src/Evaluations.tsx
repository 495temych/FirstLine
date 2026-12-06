import { useState } from "react";
import {
  bestModel,
  valuePerTicket,
  current,
  designOf,
  likely,
  newest,
  sets,
  leadSet,
  setsOf,
  spread,
  type SetId,
  workloadDesign,
} from "./accuracy";
import { api, type Evaluation } from "./api";
import { dateTime, pathLabels, percent, rate, signedChf } from "./format";
import type { Matrix } from "./barReport";
import { captured, closedRight } from "./doorValues";
import { FrontDoorStatement } from "./FrontDoor";
import { Ended } from "./Deflection";
import { DecisionMatrix, UtilityKey, type Cell } from "./Matrices";
import { Measures } from "./Measures";
import { ByGroup, RunTable, RunTickets } from "./RunTables";
import { Pills } from "./Pills";
import { useLoad } from "./useLoad";
import type { Workload } from "./workload";
import { Loading } from "./motion/Loading";

const range = ({ lo, hi }: { lo: number; hi: number }) =>
  lo === hi ? percent(lo) : `${percent(lo)}–${percent(hi)}`;

const perTicket = (run: Evaluation) => `CHF ${signedChf(valuePerTicket(run))}`;

function Statement({
  dev,
  unseen,
}: Readonly<{ dev?: Evaluation; unseen?: Evaluation }>) {
  if (!dev) {
    return (
      <section className="how-goal" aria-labelledby="accuracy-answer">
        <h2 id="accuracy-answer">No run on desk tickets yet.</h2>
      </section>
    );
  }
  const s = dev.summary;
  return (
    <section className="how-goal" aria-labelledby="accuracy-answer">
      <h2 id="accuracy-answer">
        On desk tickets it is fully right on {percent(s.action_accuracy)}
        {unseen
          ? `, and hands over ${percent(unseen.summary.path_accuracy)} of unfamiliar problems.`
          : "."}
      </h2>
      <p className="quiet">
        {s.n} tickets · {likely(s.action_accuracy, s.action_margin)} ·{" "}
        <code>{dev.model}</code>
      </p>
    </section>
  );
}

interface Figure {
  label: string;
  value: string;
  note?: string;
}

function figures(set: SetId, run: Evaluation, security: number): Figure[] {
  const s = run.summary;
  const cost = {
    label: "Value per ticket",
    value: perTicket(run),
    note: "vs. a desk with no AI",
  };
  if (set === "rules") {
    const right = run.tickets.filter((t) => t.action_correct).length;
    const dangerous = run.tickets.filter(
      (t) => t.mistake_cost_chf >= security,
    ).length;
    return [
      {
        label: "Traps passed",
        value: `${right.toString()} of ${s.n.toString()}`,
        note: likely(s.action_accuracy, s.action_margin),
      },
      {
        label: "Dangerous mistakes",
        value: dangerous.toString(),
        note: "a fix where security should look",
      },
      cost,
    ];
  }
  if (set === "front_door") {
    const share = captured(run);
    return [
      {
        label: "Solved on its own",
        value: `${closedRight(run).toString()} of ${s.n.toString()}`,
        note: "no technician needed",
      },
      {
        label: "Fully right",
        value: percent(s.action_accuracy),
        note: likely(s.action_accuracy, s.action_margin),
      },
      {
        ...cost,
        label: "Value per request",
        note: share === null ? cost.note : `${percent(share)} of the maximum`,
      },
    ];
  }
  if (set === "dev") {
    return [
      {
        label: "Fully right",
        value: percent(s.action_accuracy),
        note: likely(s.action_accuracy, s.action_margin),
      },
      {
        label: "Kappa",
        value: s.kappa === null ? "n/a" : s.kappa.toFixed(2),
        note: "agreement beyond chance, 0–1",
      },
      cost,
    ];
  }
  return [
    {
      label: "Handed over",
      value: percent(s.path_accuracy),
      note: likely(s.path_accuracy, s.path_margin),
    },
    {
      label: "Right team",
      value: rate(s.team_accuracy),
      note: "of handovers",
    },
    cost,
  ];
}

/** The headline measure of a set, to compare models on. */
const headline = (set: SetId) => (run: Evaluation) =>
  set === "unseen_dev"
    ? run.summary.path_accuracy
    : run.summary.action_accuracy;

function SetCards({
  runs,
  model,
  workload,
  security,
}: Readonly<{
  runs: Evaluation[];
  model: string;
  workload: Workload;
  security: number;
}>) {
  return (
    <section className="how-section" aria-labelledby="the-sets">
      <h2 id="the-sets">Three test sets</h2>
      <div className="set-cards">
        {setsOf[workload].map((set) => {
          const run = newest(runs, set, model, workloadDesign[workload]);
          const others = run && spread(runs, set, run.model, headline(set));
          return (
            <article key={set} className="set-card" aria-label={sets[set].name}>
              <h3>{sets[set].name}</h3>
              <p>{sets[set].about}</p>
              {run ? (
                <>
                  <dl className="tiles">
                    {figures(set, run, security).map((f) => (
                      <div key={f.label}>
                        <dt>{f.label}</dt>
                        <dd>{f.value}</dd>
                        {f.note && <dd className="quiet">{f.note}</dd>}
                      </div>
                    ))}
                  </dl>
                  <p className="quiet">
                    {run.summary.n}{" "}
                    {set === "front_door" ? "requests" : "tickets"} ·{" "}
                    <code>{run.model}</code>
                    {others && ` · other models ${range(others)}`}
                  </p>
                </>
              ) : (
                <p className="quiet">No run yet.</p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

const unique = <T,>(values: T[]) => [...new Set(values)];

/** The same paths mean different work in each workload, so each says so. */
const worthIn: Record<Workload, { title: string; escalate: string }> = {
  assistant: {
    title: "in the Assistant",
    escalate: "Escalate = fill in the ticket and pass it to the Queue.",
  },
  queue: {
    title: "in the Queue",
    escalate: "Escalate = send to a team. A technician checks every proposal.",
  },
};

/** The decisions the agent makes, each translated to CHF: what the run
 * matrices below are valued with. */
function DecisionValues({
  workload,
  matrix,
}: Readonly<{ workload: Workload; matrix: Matrix }>) {
  return (
    <section className="how-section" aria-labelledby="decision-values">
      <h2 id="decision-values">
        What each decision is worth {worthIn[workload].title}
      </h2>
      <p className="quiet">
        Compared with a desk with no AI: a technician at CHF 60 an hour, the
        employee at CHF 75. {worthIn[workload].escalate}
      </p>
      <UtilityKey matrix={matrix} />
      <p className="caption">
        Trying a fix pays once it&apos;s right more than {percent(matrix.bar)}{" "}
        of the time.
      </p>
    </section>
  );
}

/** Pick a run by what it is, not by its id: the set, the model, and the design
 * when a model ran both. It opens the newest run that matches. */
function OneRun({
  runs,
  model: workloadModel,
  workload,
}: Readonly<{
  runs: Evaluation[];
  model: string;
  workload: Workload;
}>) {
  const complete = current(runs);
  const available = setsOf[workload].filter((s) =>
    complete.some((r) => r.set === s),
  );
  const [wantSet, setSet] = useState<SetId>(leadSet(workload));
  const [wantModel, setModel] = useState(workloadModel);
  const [wantDesign, setDesign] = useState(workloadDesign[workload]);
  const [cell, setCell] = useState<Cell | null>(null);
  if (available.length === 0) return null;
  const set = available.includes(wantSet) ? wantSet : available[0];
  const onSet = complete.filter((r) => r.set === set);
  const models = unique(onSet.map((r) => r.model));
  const model = models.includes(wantModel) ? wantModel : models[0];
  const designs = unique(
    onSet.filter((r) => r.model === model).map(designOf),
  ).sort((a, b) => b.localeCompare(a)); // one call first
  const design = designs.includes(wantDesign) ? wantDesign : designs[0];
  const run = onSet.find((r) => r.model === model && designOf(r) === design);
  if (!run) return null;
  const pick = (next: Cell) => {
    setCell(
      cell?.expected === next.expected && cell.chosen === next.chosen
        ? null
        : next,
    );
  };
  return (
    <section className="how-section" aria-labelledby="by-run">
      <h2 id="by-run">Look inside a run</h2>
      <div className="run-selector">
        <Pills
          legend="Set"
          options={available}
          value={set}
          label={(s) => sets[s].name}
          onChange={(s) => {
            setSet(s);
            setCell(null);
          }}
        />
        <div className="run-picker">
          <label htmlFor="run-model">Model</label>
          <select
            id="run-model"
            value={model}
            onChange={(event) => {
              setModel(event.target.value);
              setCell(null);
            }}
          >
            {models.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
        {designs.length > 1 && (
          <Pills
            legend="Design"
            options={designs}
            value={design}
            label={(d) => (d === "loop" ? "Loop of lookups" : "One call")}
            onChange={setDesign}
          />
        )}
      </div>
      <p className="quiet">
        {dateTime(run.date)} · {run.summary.n} tickets · <code>{run.id}</code>
        {run.sliced_from !== undefined &&
          " · only tickets the Assistant would hand over"}
      </p>
      <DecisionMatrix run={run} selected={cell} onSelect={pick} />
      <p className="caption">
        Green: gain. Orange: loss. Dashed: also accepted. Click a cell to see
        its tickets.
      </p>
      <Measures run={run} />
      <details className="method">
        <summary>By family</summary>
        <ByGroup label="Family" groups={run.by_family} />
      </details>
      <details
        className="method"
        open={cell !== null || undefined}
        key={cell ? `${cell.expected}-${cell.chosen}` : "all"}
      >
        <summary>
          {cell
            ? `Right answer ${pathLabels[cell.expected]}, chosen ${pathLabels[cell.chosen]}`
            : `Every ticket, ${run.tickets.length.toString()}`}
        </summary>
        {cell && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setCell(null);
            }}
          >
            Show every ticket
          </button>
        )}
        <RunTickets run={run} cell={cell} />
      </details>
    </section>
  );
}

/** Decision accuracy for one workload: a statement, the two sets side by
 * side, then one run opened up as two matrices. */
export function Evaluations({ workload }: Readonly<{ workload: Workload }>) {
  const { data, error } = useLoad(api.evaluations);
  if (error) return <p className="notice alert">{error}</p>;
  if (!data) return <Loading label="Loading the evaluation" />;
  const runs = data.runs.filter((r) => (r.mode ?? "queue") === workload);
  if (runs.length === 0) {
    return (
      <p className="notice">
        No evaluations of this workload yet. Run{" "}
        <code>
          uv run -m evals --tiny
          {workload === "assistant" ? " --mode assistant" : ""}
        </code>{" "}
        to create one.
      </p>
    );
  }
  const design = workloadDesign[workload];
  const lead = leadSet(workload);
  const model =
    bestModel(runs, design, data.models[workload], lead) ??
    bestModel(runs, design, data.models[workload]) ??
    data.models[workload];
  const first = newest(runs, lead, model, design);
  const shown = first?.model ?? model;
  const assistant = workload === "assistant";
  const door = assistant && first?.set === lead ? first : undefined;
  return (
    <div className="how accuracy" key={workload}>
      {assistant ? (
        <FrontDoorStatement run={door} minutes={data.minutes} />
      ) : (
        <Statement
          dev={first}
          unseen={newest(runs, "unseen_dev", shown, design)}
        />
      )}
      {door && <Ended run={door} security={data.costs.security} />}
      <DecisionValues workload={workload} matrix={data.matrices[workload]} />
      <SetCards
        runs={runs}
        model={shown}
        workload={workload}
        security={data.costs.security}
      />
      <OneRun runs={runs} model={shown} workload={workload} />
      <details className="method">
        <summary>Every run, {runs.length} in all</summary>
        <RunTable runs={runs} />
      </details>
    </div>
  );
}

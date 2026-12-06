import type { Evaluation, Summary } from "./api";
import { chf, dateTime, pathLabels, percent, rappen, rate } from "./format";
import { expectedPath, likely } from "./accuracy";
import type { Cell } from "./Matrices";

const setNames: Record<string, string> = {
  front_door: "chat requests",
  front_door_held_out: "chat requests, held-out",
  kb: "knowledge base",
  dev: "desk tickets",
  held_out: "desk tickets, held-out",
  rules: "policy traps",
  rules_held_out: "policy traps, held-out",
  unseen_dev: "unfamiliar problems",
  unseen_held_out: "unfamiliar problems, held-out",
};

function withMargin(share: number | null, margin: number | null) {
  if (share === null || margin === null) return "n/a";
  return `${percent(share)} (${likely(share, margin)})`;
}

function setName(run: Evaluation) {
  const kinds = [
    run.tiny && "tiny",
    run.sample && "sample",
    run.rescored_from && "re-scored",
  ].filter(Boolean);
  const name = setNames[run.set] ?? run.set;
  return kinds.length ? `${name} (${kinds.join(", ")})` : name;
}

export function RunTable({ runs }: Readonly<{ runs: Evaluation[] }>) {
  return (
    <div className="table-scroll">
      <table>
        <Head
          names={[
            "Date",
            "Set",
            "Model",
            "Fully right",
            "Mistakes (CHF)",
            "Cost per ticket",
          ]}
        />
        <tbody>
          {runs.map((run) => {
            const s = run.summary;
            return (
              <tr key={run.id}>
                <td>{dateTime(run.date)}</td>
                <td>
                  {setName(run)}
                  {run.design === "loop" && (
                    <span className="quiet"> loop</span>
                  )}
                </td>
                <td>
                  <code>{run.model}</code>
                </td>
                <td>{withMargin(s.action_accuracy, s.action_margin)}</td>
                <td>{chf(s.mistake_cost_chf)}</td>
                <td>{rappen(s.cost_per_ticket_chf)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Head({ names }: Readonly<{ names: string[] }>) {
  return (
    <thead>
      <tr>
        {names.map((name) => (
          <th key={name} scope="col">
            {name}
          </th>
        ))}
      </tr>
    </thead>
  );
}

export function ByGroup({
  label,
  groups,
}: Readonly<{ label: string; groups: Record<string, Summary> }>) {
  return (
    <div className="table-scroll">
      <table>
        <Head
          names={[
            label,
            "Tickets",
            "Path",
            "Action",
            "Team",
            "Cause",
            "Mistakes (CHF)",
            "Cost per ticket",
          ]}
        />
        <tbody>
          {Object.entries(groups).map(([group, s]) => (
            <tr key={group}>
              <td>{group}</td>
              <td>{s.n}</td>
              <td>{percent(s.path_accuracy)}</td>
              <td>{percent(s.action_accuracy)}</td>
              <td>{rate(s.team_accuracy)}</td>
              <td>{rate(s.cause_accuracy)}</td>
              <td>{chf(s.mistake_cost_chf)}</td>
              <td>{rappen(s.cost_per_ticket_chf)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Every ticket of a run, or only those in one cell of the matrix. */
export function RunTickets({
  run,
  cell = null,
}: Readonly<{ run: Evaluation; cell?: Cell | null }>) {
  const shown = cell
    ? run.tickets.filter(
        (t) => expectedPath(t) === cell.expected && t.path === cell.chosen,
      )
    : run.tickets;
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {[
              "Result",
              "Ticket",
              "Text",
              "Right answer",
              "Agent",
              "Right tool or queue",
              "Agent's tool or queue",
              "Mistake (CHF)",
              "Error",
            ].map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((t) => (
            <tr key={t.id}>
              <td className={t.action_correct ? "right" : "wrong"}>
                {t.action_correct ? "Correct" : "Wrong"}
              </td>
              <td>{t.id}</td>
              <td className="wide">{t.text}</td>
              <td>{t.expected_paths.map((p) => pathLabels[p]).join(" or ")}</td>
              <td>{pathLabels[t.path]}</td>
              <td>
                <code>
                  {[...t.expected_tools, ...t.expected_queues].join(", ")}
                </code>
              </td>
              <td>
                <code>{t.queue ?? t.tool ?? ""}</code>
              </td>
              <td>{chf(t.mistake_cost_chf)}</td>
              <td>{t.error ?? ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

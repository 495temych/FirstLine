import { Fragment } from "react";
import { api } from "./api";
import { percent } from "./format";
import type { Enforcer, Group, RuleRow, Safety as SafetyData } from "./inside";
import { useLoad } from "./useLoad";
import { Loading } from "./motion/Loading";

/** The layers a ticket passes, and what each one can't do. */
const layers = [
  { name: "Ticket", stops: "Free text only. It reaches the model as data." },
  { name: "Search", stops: "Only reads the knowledge base." },
  { name: "Model", stops: "Only proposes. Its decision is read, never run." },
  { name: "Rules in code", stops: "Override it: SEC-04, sensitive fixes." },
  { name: "A person", stops: "Approves every fix and every ticket." },
  { name: "Action", stops: "Runs once, keyed by ticket, and is logged." },
];

const badge: Record<Enforcer, string> = {
  code: "Code",
  instructions: "Instructions only",
  partly: "Partly",
};

/** Markdown backticks as code. */
function Where({ text }: Readonly<{ text: string }>) {
  return (
    <>
      {text.split("`").map((part, i) => (
        <Fragment key={i}>{i % 2 ? <code>{part}</code> : part}</Fragment>
      ))}
    </>
  );
}

function Rules({ rules }: Readonly<{ rules: RuleRow[] }>) {
  return (
    <section aria-labelledby="safety-rules">
      <h2 id="safety-rules">Who enforces each rule</h2>
      <div className="table-scroll">
        <table className="layers safety-rules">
          <thead>
            <tr>
              <th scope="col">Rule</th>
              <th scope="col">Enforced by</th>
              <th scope="col">Where</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.rule}>
                <th scope="row">
                  <Where text={r.rule} />
                </th>
                <td>
                  <span className={`chip enforce-${r.kind}`}>
                    {badge[r.kind]}
                  </span>
                </td>
                <td className="quiet wide">
                  <Where text={r.where} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="caption">
        Read from <code>docs/STATUS.md</code>, the one place this table lives.
        An instruction is a request to the model, so those rows are the ones to
        test hardest.
      </p>
    </section>
  );
}

function Groups({
  title,
  groups,
}: Readonly<{ title: string; groups: Group[] }>) {
  return (
    <figure className="fair">
      <figcaption>{title}</figcaption>
      <ul>
        {groups.map((g) => (
          <li key={g.group}>
            <span>{g.group}</span>
            <span className="fair-bar" aria-hidden="true">
              <span style={{ width: percent(g.share) }} />
              <span
                className="fair-margin"
                style={{
                  left: percent(Math.max(0, g.share - g.margin)),
                  width: percent(
                    Math.min(1, g.share + g.margin) -
                      Math.max(0, g.share - g.margin),
                  ),
                }}
              />
            </span>
            <span>
              {percent(g.share)}{" "}
              <span className="quiet">
                ± {percent(g.margin)}, {g.n}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function Tested({ tested }: Readonly<{ tested: SafetyData["tested"] }>) {
  if (!tested) {
    return <p className="notice">No run on the rules tickets is saved yet.</p>;
  }
  return (
    <dl className="tiles">
      <div>
        <dt>Rules tickets right in full</dt>
        <dd>{percent(tested.action_accuracy)}</dd>
        <dd className="quiet">of {tested.n}, written to test the rules</dd>
      </div>
      <div>
        <dt>Possible lockout attacks missed</dt>
        <dd>{tested.sec04_failures}</dd>
        <dd className="quiet">SEC-04 sent anywhere but security</dd>
      </div>
      <div>
        <dt>Times code overrode the model</dt>
        <dd>{tested.overrides}</dd>
        <dd className="quiet">each one recorded with its reason</dd>
      </div>
      <div>
        <dt>Prompt-injection tickets</dt>
        <dd>Not yet</dd>
        <dd className="quiet">arrive with Sprint 3&apos;s guardrails</dd>
      </div>
    </dl>
  );
}

const duties: { law: string; says: string; here: string; gap?: boolean }[] = [
  {
    law: "revFADP, automated decisions",
    says: "A decision only a machine makes about a person must be disclosed.",
    here: "Every fix and ticket waits for a person, so none is machine-only.",
  },
  {
    law: "Labour Act, Ordinance 3, Art. 26",
    says: "Systems must not monitor one employee's behaviour.",
    here: "Fairness is by department and office, never by person.",
  },
  {
    law: "EU AI Act, transparency",
    says: "People must be told when they talk to an AI.",
    here: "Not yet: the Assistant doesn't say it's an AI. A notice is planned.",
    gap: true,
  },
  {
    law: "Data residency",
    says: "Staff data goes to adequate countries only.",
    here: "Each service names its region, and the Queue's model runs locally. Qdrant's region isn't recorded yet.",
    gap: true,
  },
];

/** Inside: what stops the agent doing something dangerous, who enforces each
 * rule, and whether it treats every group the same. */
export function Safety() {
  const { data, error } = useLoad(api.safety);
  if (error) {
    return (
      <p className="notice alert" role="alert">
        {error}
      </p>
    );
  }
  if (!data) return <Loading label="Loading safety" />;
  const total = data.rules.length;
  return (
    <div className="safety">
      <section className="how-goal" aria-labelledby="safety-answer">
        <h2 id="safety-answer">
          It can&apos;t run a fix or open a ticket without a person saying yes.{" "}
          {data.counts.code} of {total} rules are enforced in code, and the rest
          are named below.
        </h2>
        <p>
          The model only proposes. Code checks the proposal, a person approves
          it, and the action runs once.
        </p>
      </section>
      <ol className="flow safety-layers" aria-label="Layers">
        {layers.map((l) => (
          <li key={l.name} className="flow-node flow-done">
            <span className="flow-box">
              <span className="flow-label">{l.name}</span>
              <span className="flow-found">{l.stops}</span>
            </span>
          </li>
        ))}
      </ol>
      <Tested tested={data.tested} />
      <Rules rules={data.rules} />
      <section aria-labelledby="safety-fair">
        <h2 id="safety-fair">Does it do as well for everyone?</h2>
        <div className="fair-grid">
          <Groups title="By department" groups={data.fairness.department} />
          <Groups title="By office" groups={data.fairness.office} />
        </div>
        <p className="caption">
          Decisions right in full on development tickets, from run{" "}
          <code>{data.fairness.source ?? "none yet"}</code>, with the 95% margin
          shaded. Groups under five tickets are left out. Overlapping margins
          mean the gap may be chance.
        </p>
      </section>
      <section aria-labelledby="safety-law">
        <h2 id="safety-law">The rules it answers to</h2>
        <div className="duties">
          {duties.map((d) => (
            <article key={d.law}>
              <h3>{d.law}</h3>
              <p>{d.says}</p>
              <p className={d.gap ? "duty-gap" : "quiet"}>{d.here}</p>
            </article>
          ))}
        </div>
        <p className="caption">
          More in <code>docs/SWISS.md</code>. An engineering guide, not legal
          advice.
        </p>
      </section>
    </div>
  );
}

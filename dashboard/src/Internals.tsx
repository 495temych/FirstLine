import { useState } from "react";
import { Architecture } from "./Architecture";
import { api } from "./api";
import type { AgentMode, AgentView, SearchScore } from "./agentView";
import { linkTo } from "./nav";
import { percent, rappen, seconds } from "./format";
import { Route } from "./HowItWorks";
import { Pills } from "./Pills";
import { useLoad } from "./useLoad";
import {
  type Workload,
  workloadFrom,
  workloadLabels,
  workloads,
  withWorkload,
} from "./workload";
import { Loading } from "./motion/Loading";

const SECTIONS = [
  ["architecture", "Architecture"],
  ["route", "Route"],
  ["search", "Search"],
  ["call", "Model call"],
  ["lookups", "Lookups"],
  ["tools", "Tools"],
  ["rules", "Rules"],
  ["stack", "Stack"],
  ["limits", "Limits"],
] as const;

const two = (n: number) => n.toFixed(2);

function AtAGlance({ mode }: Readonly<{ mode: AgentMode }>) {
  const m = mode.measured;
  const rows: [string, string][] = [
    ["Who asks", mode.who],
    [
      "How it decides",
      mode.lookups > 0
        ? `Up to ${mode.lookups.toString()} lookups, then one decision`
        : "One model call, one decision",
    ],
    ["Model", mode.model],
    ["Spending limit", mode.limit],
    ["Who approves", mode.approves],
    ["A sensitive fix", mode.sensitive],
    ["It ends", mode.ends],
  ];
  return (
    <section className="how-section" aria-labelledby="glance">
      <h2 id="glance">At a glance</h2>
      <dl className="glance">
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{name === "Model" ? <code>{value}</code> : value}</dd>
          </div>
        ))}
      </dl>
      {m && (
        <dl className="tiles" aria-label="Measured">
          <div>
            <dt>Fully right</dt>
            <dd>{percent(m.action_accuracy)}</dd>
          </div>
          <div>
            <dt>Typical time</dt>
            <dd>{seconds(m.time_p50_sec)}</dd>
          </div>
          <div>
            <dt>Model cost</dt>
            <dd>
              {m.cost_per_ticket_chf === 0
                ? "CHF 0"
                : rappen(m.cost_per_ticket_chf)}
            </dd>
            {m.cost_per_ticket_chf === 0 && (
              <dd className="quiet">runs on our own PC</dd>
            )}
          </div>
        </dl>
      )}
      {m && (
        <p className="quiet">
          {m.n} test {m.set === "front_door" ? "chat requests" : "desk tickets"}{" "}
          · <code>{m.run}</code>
        </p>
      )}
    </section>
  );
}

const hits = (s?: SearchScore) =>
  s?.hit_rate == null
    ? "–"
    : `${Math.round(s.hit_rate * s.covered).toString()} of ${s.covered.toString()}`;

const quiet = (s?: SearchScore) =>
  s?.false_match_rate == null
    ? "–"
    : `${Math.round((1 - s.false_match_rate) * s.uncovered).toString()} of ${s.uncovered.toString()}`;

function Search({
  search,
  loop,
}: Readonly<{ search: AgentView["search"]; loop: boolean }>) {
  const { bar, scores } = search;
  const local = Object.entries(search.chat_by_model).find(
    ([model]) => model !== search.embedding_model,
  );
  const steps = [
    {
      name: "Embed",
      does: `The request becomes a vector, by ${search.embedding_model}${search.hosted ? ", hosted by OpenAI" : ", on this machine"}.`,
    },
    {
      name: "Find the closest",
      does: `Qdrant compares it with ${search.sections.toString()} guide sections and policies.`,
    },
    {
      name: "Clear the bar",
      does: `A guide counts at ${two(bar.sure)}, or at ${two(bar.threshold)} with a ${two(bar.margin)} lead. Otherwise: no guide.`,
    },
    {
      name: "Search again",
      does: loop
        ? "On a miss, the loop rewrites the request in a technician's words and searches once more."
        : "In one call, it decides with what the first search found.",
    },
  ];
  return (
    <section className="how-section" aria-labelledby="search">
      <h2 id="search">Search</h2>
      <ol className="flow-steps">
        {steps.map((step) => (
          <li key={step.name}>
            <strong>{step.name}</strong>
            <span>{step.does}</span>
          </li>
        ))}
      </ol>
      <dl className="tiles" aria-label="How well search does">
        <div>
          <dt>Chat requests, right guide</dt>
          <dd>{hits(scores.front_door?.summary)}</dd>
          {local && (
            <dd className="quiet">
              {hits(local[1])} with {local[0]}
            </dd>
          )}
        </div>
        <div>
          <dt>Desk tickets, right guide</dt>
          <dd>{hits(scores.dev?.summary)}</dd>
        </div>
        <div>
          <dt>Unfamiliar problems, rightly none</dt>
          <dd>{quiet(scores.unseen_dev?.summary)}</dd>
        </div>
      </dl>
      <h3>Techniques</h3>
      <ul className="techniques">
        {search.techniques.map((t) => (
          <li key={t.name}>
            <span
              className={`status status-${t.status.split(",")[0].replace(" ", "-")}`}
            >
              {t.status}
            </span>
            <strong>{t.name}</strong>{" "}
            <span className="quiet">{t.technical}</span>
            <p>{t.does}</p>
          </li>
        ))}
      </ul>
      <p className="quiet">
        <a href={linkTo("retrieval", window.location.search)}>Try a search</a>{" "}
        and see every score in Retrieval.
      </p>
    </section>
  );
}

function Call({
  call,
  loop,
}: Readonly<{ call: AgentView["call"]; loop: boolean }>) {
  return (
    <section className="how-section" aria-labelledby="call">
      <h2 id="call">Model call</h2>
      <ol className="flow-steps">
        <li>
          <strong>Read</strong>
          <span>
            The instructions, the requester&apos;s record and the guides search
            found.
          </span>
        </li>
        {loop && (
          <li>
            <strong>Look things up</strong>
            <span>
              Up to {call.max_lookups} read-only lookups, if they could change
              the decision.
            </span>
          </li>
        )}
        <li>
          <strong>Fill in the form</strong>
          <span>
            One forced tool call, <code>{call.tool}</code>. It can&apos;t answer
            in free text.
          </span>
        </li>
        <li>
          <strong>Checked by code</strong>
          <span>
            Pydantic checks the form; an unreadable one goes to a person.
          </span>
        </li>
      </ol>
      <h3>The form, in the order it&apos;s filled</h3>
      <dl className="form-fields">
        {call.form.map((field) => (
          <div key={field.name}>
            <dt>
              <code>{field.name}</code>
              {field.required && <span className="quiet"> required</span>}
            </dt>
            <dd>{field.does}</dd>
          </div>
        ))}
      </dl>
      <p className="caption">
        Reasoning comes first, so it explains before it decides.
      </p>
    </section>
  );
}

function Lookups({
  lookups,
  loop,
}: Readonly<{ lookups: AgentView["lookups"]; loop: boolean }>) {
  return (
    <section className="how-section" aria-labelledby="lookups">
      <h2 id="lookups">Lookups</h2>
      <p className="quiet">
        {loop
          ? "Read-only. Code passes the ticket and the requester, so the model can't name another."
          : "One call uses none of these."}
      </p>
      <div className="measure-cards">
        {lookups.map((l) => (
          <div key={l.name}>
            <code>
              {l.name}({l.takes.join(", ")})
            </code>
            <p>{l.does}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

const firstSentence = (text: string) => text.split(/(?<=\.)\s/)[0];

function Tools({
  tools,
  workload,
}: Readonly<{ tools: AgentView["tools"]; workload: Workload }>) {
  const groups = [
    {
      name: "Routine",
      means: "Their own account or device",
      rows: tools.filter((t) => t.tier === "routine" && !t.escalation),
    },
    {
      name: "Sensitive",
      means: "Access, security or shared systems",
      rows: tools.filter((t) => t.tier === "sensitive" && !t.escalation),
    },
    {
      name: "Handover",
      means: "When another team must act",
      rows: tools.filter((t) => t.escalation),
    },
  ];
  return (
    <section className="how-section" aria-labelledby="tools">
      <h2 id="tools">Tools it can propose</h2>
      <p className="quiet">
        Every one is simulated, and none runs without a person.
      </p>
      {groups.map((g) => (
        <section key={g.name} aria-label={`${g.name} tools`}>
          <h3>
            {g.name} <span className="quiet">· {g.means}</span>
          </h3>
          <p className="tool-approval">{g.rows[0]?.[workload]}</p>
          <div className="measure-cards">
            {g.rows.map((t) => (
              <div key={t.name}>
                <code>{t.name}</code>
                <p>{firstSentence(t.does)}</p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </section>
  );
}

function Rules({ rules }: Readonly<{ rules: AgentView["rules"] }>) {
  return (
    <section className="how-section" aria-labelledby="rules">
      <h2 id="rules">Rules in code</h2>
      <p className="quiet">
        They run after the model, so no prompt can talk past them.
      </p>
      <ol className="rule-list">
        {rules.map((r) => (
          <li key={r.name}>
            <strong>{r.name}</strong>: {r.does} <code>{r.code}</code>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Stack({ stack }: Readonly<{ stack: AgentView["stack"] }>) {
  return (
    <section className="how-section" aria-labelledby="stack">
      <h2 id="stack">Stack</h2>
      <div className="table-scroll">
        <table aria-label="Stack">
          <thead>
            <tr>
              {["Part", "What it does here", "Code"].map((name) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stack.map((s) => (
              <tr key={s.name}>
                <th scope="row">{s.name}</th>
                <td>{s.role}</td>
                <td>
                  <code>{s.where}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** The agent's internals, per workload: how a request travels, how search, the
 * model call and its lookups work, what it may propose, the rules after it and
 * the parts it's built from. Everything is read from the code. */
export function Internals() {
  const { data, error } = useLoad(api.agent);
  const { data: overview } = useLoad(api.overview);
  const [workload, setWorkload] = useState<Workload>(() =>
    workloadFrom(window.location.search),
  );
  if (error) {
    return (
      <p className="notice alert" role="alert">
        {error}
      </p>
    );
  }
  if (!data) return <Loading label="Loading the agent" />;
  const loop = data.modes[workload].lookups > 0;
  return (
    <div className="how internals" key={workload}>
      <section className="how-goal" aria-labelledby="internals-answer">
        <h2 id="internals-answer">
          Search the guides, one decision on a fixed form, rules in code, and a
          person before anything changes.
        </h2>
        <Pills
          legend="Workload"
          options={workloads}
          value={workload}
          label={(w) => workloadLabels[w]}
          onChange={(next) => {
            setWorkload(next);
            window.history.replaceState(
              null,
              "",
              withWorkload(window.location.search, next),
            );
          }}
        />
        <nav className="section-index" aria-label="On this page">
          {SECTIONS.map(([id, name]) => (
            <a key={id} href={`#${id}`}>
              {name}
            </a>
          ))}
        </nav>
      </section>
      <AtAGlance mode={data.modes[workload]} />
      <Architecture />
      <section className="how-section" aria-labelledby="route">
        <h2 id="route">Route</h2>
        <p className="quiet">Pick a step to see what happens there.</p>
        {overview && <Route overview={overview} loop={loop} />}
      </section>
      <Search search={data.search} loop={loop} />
      <Call call={data.call} loop={loop} />
      <Lookups lookups={data.lookups} loop={loop} />
      <Tools tools={data.tools} workload={workload} />
      <Rules rules={data.rules} />
      <Stack stack={data.stack} />
      <section className="how-section" aria-labelledby="limits">
        <h2 id="limits">Limits</h2>
        <ul>
          {data.limits.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

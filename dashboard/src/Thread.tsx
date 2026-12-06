import { useState } from "react";
import Markdown from "react-markdown";
import type { Gate, Run } from "./api";
import { Handover } from "./Handover";
import { Action } from "./Action";
import { pathLabels } from "./format";
import { Retrieval, RuleNotice } from "./Route";
import { Checklist } from "./Checklist";
import { Sources } from "./Sources";
import { answers } from "./steps";

function Request({ run }: Readonly<{ run: Run }>) {
  const who = run.requester;
  return (
    <div className="message from-person">
      <p className="sender">
        {who.id}, {who.department}, {who.office}
      </p>
      <p className="query">{run.query}</p>
    </div>
  );
}

function Decision({
  run,
  onLight,
}: Readonly<{ run: Run; onLight: (step?: string) => void }>) {
  return (
    <div className="decision">
      <p className="path-name">{pathLabels[run.path]}</p>
      {run.rule && <RuleNotice rule={run.rule} />}
      <div className="prose">
        {run.reasoning ? (
          <Markdown>{run.reasoning}</Markdown>
        ) : (
          <p>No reasoning returned.</p>
        )}
      </div>
      <Sources run={run} onLight={onLight} />
      <details className="knowledge">
        <summary>Knowledge used</summary>
        <Retrieval run={run} />
      </details>
    </div>
  );
}

/** One ticket as a conversation: the request, the agent's work, and the gates. */
export function Thread(
  props: Readonly<{
    run: Run;
    busy: boolean;
    onAnswer: (gate: Gate, approved: boolean) => void;
  }>,
) {
  const { run } = props;
  const [lit, setLit] = useState<string>();
  const working = run.status === "running";
  const how =
    run.design === "loop"
      ? "Looks things up, then decides"
      : "Decides in one call";
  return (
    <div className="thread">
      <Request run={run} />
      <section
        className={`message from-agent path-${working ? "none" : run.path}`}
        aria-label="FirstLine's reply"
        aria-busy={working}
      >
        <p className="sender">
          <span className="agent-mark" aria-hidden="true">
            FL
          </span>
          FirstLine <span className="design">{working ? "Working" : how}</span>
        </p>
        <Checklist run={run} lit={lit} />
        {!working && run.status !== "failed" && (
          <Decision run={run} onLight={setLit} />
        )}
      </section>
      {answers(run).map((answer) => (
        <div key={answer.gate} className="message from-person answer">
          <p className="sender">You</p>
          <p>{answer.text}</p>
        </div>
      ))}
      {!working && run.status !== "failed" && (
        <section
          className={run.pending ? "gate-card" : "outcome"}
          aria-label={run.pending ? "Waiting for you" : "What happened"}
        >
          {run.pending && (
            <p className="gate-title">
              <span className="diamond" aria-hidden="true" />
              Waiting for you
            </p>
          )}
          <Action run={run} busy={props.busy} onAnswer={props.onAnswer} />
          {run.handover && run.path === "ESCALATE" && (
            <Handover data={run.handover} />
          )}
        </section>
      )}
    </div>
  );
}

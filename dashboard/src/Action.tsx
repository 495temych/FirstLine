import { useId, useState } from "react";
import { RiCheckLine } from "@remixicon/react";
import type { DraftTicket, Gate, Run, ToolResult } from "./api";
import { HoldButton } from "./HoldButton";
import { dateTime } from "./format";
import { actionState } from "./gates";
import { useOpenInQueue } from "./openInQueue";

interface Choice {
  gate: Gate;
  yes: string;
  no: string;
  busy: boolean;
  onAnswer: (gate: Gate, approved: boolean) => void;
  /** The yes changes something, so it takes a press and hold. */
  hold?: boolean;
}

function Choices(props: Readonly<Choice>) {
  const { gate, yes, no, busy, onAnswer } = props;
  return (
    <div className="choices">
      {props.hold ? (
        <HoldButton
          label={yes}
          hint="Press and hold to confirm"
          disabled={busy}
          onConfirm={() => {
            onAnswer(gate, true);
          }}
        />
      ) : (
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={() => {
            onAnswer(gate, true);
          }}
        >
          {yes}
        </button>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          onAnswer(gate, false);
        }}
      >
        {no}
      </button>
    </div>
  );
}

function Facts({ facts }: Readonly<{ facts: [string, string | undefined][] }>) {
  return (
    <dl className="facts">
      {facts.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ProposedFix({ run }: Readonly<{ run: Run }>) {
  return (
    <div className="draft">
      <h3>Proposed fix</h3>
      <code>{run.tool_name}</code>
      <Facts
        facts={Object.entries(run.tool_input ?? {}).map(([name, value]) => [
          name,
          String(value),
        ])}
      />
    </div>
  );
}

function TicketCard({ ticket }: Readonly<{ ticket: DraftTicket }>) {
  const details: [string, string | undefined][] =
    ticket.source === "decline"
      ? [
          ["Declined fix", ticket.declined_tool],
          ["Reason", ticket.reason],
          ["Diagnosis", ticket.diagnostic_summary],
        ]
      : [["Summary", ticket.summary]];
  return (
    <div className="draft">
      <h3>Draft ServiceNow incident</h3>
      <Facts
        facts={[
          ["Queue", ticket.queue],
          ["Priority", ticket.priority],
          ...details,
        ]}
      />
    </div>
  );
}

/** A fix that ran, folded to one line, as Kokonut UI's approved tool calls fold
 * into a trace (MIT, kokonutui.com). Its input and output open on click. */
function Done(
  props: Readonly<{ result: ToolResult; title: string; run: Run }>,
) {
  const [open, setOpen] = useState(false);
  const outputId = useId();
  const { result, run } = props;
  return (
    <div className="trace-line good">
      <button
        type="button"
        className="trace-head"
        aria-expanded={open}
        aria-controls={outputId}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <RiCheckLine className="trace-icon" aria-hidden="true" />
        <strong>{props.title}</strong>
        {run.tool_name && <code>{run.tool_name}</code>}
        <small>{dateTime(result.timestamp)}</small>
      </button>
      <div id={outputId} className="trace-output" hidden={!open}>
        <Facts
          facts={Object.entries(run.tool_input ?? {}).map(([name, value]) => [
            name,
            String(value),
          ])}
        />
        <p>{result.detail}</p>
      </div>
    </div>
  );
}

/** A ticket the employee confirmed goes to the Queue, where a technician
 * checks it, so the page shows it leaving and offers to follow it. */
function TicketDone({ result }: Readonly<{ result: ToolResult }>) {
  const open = useOpenInQueue();
  const number = result.ticket_number;
  return (
    <div className="notice good handed-over">
      <strong>
        Ticket {number ?? ""} created (simulated) and sent to the Queue
      </strong>
      <p>{result.detail}</p>
      <ol className="handoff" aria-label="Where the ticket goes">
        <li className="handoff-done">You confirmed it</li>
        <li className="handoff-now">A technician checks it in the Queue</li>
        <li>The team fixes it</li>
      </ol>
      {open && number && (
        <button
          type="button"
          className="primary"
          onClick={() => {
            open(number);
          }}
        >
          See it in the Queue
        </button>
      )}
      <small>{dateTime(result.timestamp)}</small>
    </div>
  );
}

function TicketGate({
  run,
  busy,
  onAnswer,
}: Readonly<Pick<Choice, "busy" | "onAnswer"> & { run: Run }>) {
  if (run.pending?.kind !== "confirm_ticket") return null;
  return (
    <>
      <TicketCard ticket={run.pending.ticket} />
      <p className="held">
        Creating it notifies the on-call technician for{" "}
        {run.pending.ticket.queue}.
      </p>
      <Choices
        gate="confirm_ticket"
        yes="Create ticket"
        no="Don't create ticket"
        busy={busy}
        onAnswer={onAnswer}
      />
    </>
  );
}

export function Action(
  props: Readonly<{
    run: Run;
    busy: boolean;
    onAnswer: (gate: Gate, approved: boolean) => void;
  }>,
) {
  const { run, busy, onAnswer } = props;
  const state = actionState(run);
  const fix = run.path === "AUTO_FIX" && <ProposedFix run={run} />;

  switch (state) {
    case "out_of_scope":
      return <p>Outside IT support, so no action was taken.</p>;
    case "no_tools":
      return (
        <p>
          With the knowledge base off, the agent has no tools and chooses no
          path. Turn it back on to see a grounded answer.
        </p>
      );
    case "await_self_serve":
      return (
        <>
          <p className="held">
            The steps are in the reasoning above. Did they work?
          </p>
          <Choices
            gate="self_serve"
            yes="This resolved it"
            no="It didn't, escalate to a technician"
            busy={busy}
            onAnswer={onAnswer}
          />
        </>
      );
    case "await_fix":
      return (
        <>
          {fix}
          <p className="held">This fix won't run until you confirm it.</p>
          <Choices
            gate="confirm_fix"
            yes="Run fix"
            no="Decline fix"
            busy={busy}
            onAnswer={onAnswer}
            hold
          />
        </>
      );
    case "await_ticket":
      return <TicketGate run={run} busy={busy} onAnswer={onAnswer} />;
    case "await_declined_ticket":
      return (
        <>
          {fix}
          <p>
            Fix declined. This ticket is pre-filled from the diagnosis above,
            with no new model call.
          </p>
          <TicketGate run={run} busy={busy} onAnswer={onAnswer} />
        </>
      );
    case "resolved":
      return <p className="notice good">Marked as resolved.</p>;
    case "fix_done":
      return (
        run.tool_result && (
          <Done
            result={run.tool_result}
            title="Fix ran (simulated)"
            run={run}
          />
        )
      );
    case "ticket_done":
      return (
        <>
          {fix}
          {run.tool_result && <TicketDone result={run.tool_result} />}
        </>
      );
    case "skipped":
      return (
        <>
          {fix}
          <p className="notice">
            {run.path === "AUTO_FIX"
              ? "Fix declined and no ticket created."
              : "No ticket created."}
          </p>
        </>
      );
  }
}

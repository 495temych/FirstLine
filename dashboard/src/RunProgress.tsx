/* What the agent is doing, after Kokonut UI's "AI State Loading" (MIT,
   kokonutui.com): a step per station with its state, a rail that fills as each
   one finishes, what each found in a sentence, and a title that says what's
   happening now. Once the ticket is closed, the steps fold into that title,
   which opens them again. */
import { useEffect, useId, useState } from "react";
import {
  RiArrowDownSLine,
  RiCheckLine,
  RiCloseLine,
  RiPauseFill,
} from "@remixicon/react";
import type { QueueTicket } from "./api";
import { seconds } from "./format";
import {
  progressOf,
  progressTitle,
  type ProgressState,
  type ProgressStep,
} from "./flowSteps";

const SAID: Record<ProgressState, string> = {
  pending: "Still to come",
  running: "Working",
  done: "Done",
  gate: "Waiting for a person",
  error: "Stopped",
};

function Mark({ state }: Readonly<{ state: ProgressState }>) {
  return (
    <span className={`progress-mark ${state}`} aria-hidden="true">
      {state === "done" && <RiCheckLine />}
      {state === "error" && <RiCloseLine />}
      {state === "gate" && <RiPauseFill />}
    </span>
  );
}

function Row({ step }: Readonly<{ step: ProgressStep }>) {
  return (
    <li className={`progress-step ${step.state}`}>
      <Mark state={step.state} />
      <div className="progress-body">
        <p className="progress-label">
          <span className="sr-only">{SAID[step.state]}: </span>
          {step.label}
        </p>
        {step.detail && <p className="progress-detail">{step.detail}</p>}
      </div>
    </li>
  );
}

/** Whole seconds since the agent started on this ticket, while it works. */
function useElapsed(id: string, working: boolean) {
  const [since, setSince] = useState<{ id: string; at: number }>();
  const [now, setNow] = useState(0);
  // A run that stops, such as a replay, starts its clock afresh next time.
  if (!working && since) setSince(undefined);
  useEffect(() => {
    if (!working) return;
    const tick = setInterval(() => {
      const at = performance.now();
      setSince((was) => (was?.id === id ? was : { id, at }));
      setNow(at);
    }, 500);
    return () => {
      clearInterval(tick);
    };
  }, [id, working]);
  if (!working || since?.id !== id) return 0;
  return Math.max(0, Math.floor((now - since.at) / 1000));
}

export function RunProgress(
  props: Readonly<{ ticket: QueueTicket; bar: number }>,
) {
  const { ticket } = props;
  const steps = progressOf(ticket, props.bar);
  const closed = ticket.state === "closed";
  const working = ticket.state === "working";
  const elapsed = useElapsed(ticket.id, working);
  const listId = useId();
  // Open while there's something to watch, folded once it's closed.
  const key = `${ticket.id}:${String(closed)}`;
  const [open, setOpen] = useState(!closed);
  const [was, setWas] = useState(key);
  if (was !== key) {
    setWas(key);
    setOpen(!closed);
  }
  let title = progressTitle(ticket, steps);
  if (closed && ticket.agent_seconds !== null) {
    title = `Worked for ${seconds(ticket.agent_seconds)}`;
  }
  return (
    <div className="run-say progress">
      <p className="run-say-head">What it&apos;s doing</p>
      <button
        type="button"
        className="progress-head"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setOpen(!open);
        }}
      >
        <output>{title}</output>
        {working && <span className="progress-time">{elapsed} s</span>}
        {closed && (
          <span className="progress-time">· {steps.length} steps</span>
        )}
        <RiArrowDownSLine className="steps-chevron" aria-hidden="true" />
      </button>
      <ol id={listId} className="progress-steps" hidden={!open}>
        {steps.map((step) => (
          <Row key={step.key} step={step} />
        ))}
      </ol>
    </div>
  );
}

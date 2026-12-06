import { useEffect, useMemo, useState } from "react";
import { RiPlayFill, RiStopFill } from "@remixicon/react";
import type { QueueTicket } from "./api";
import { AgentFlow } from "./AgentFlow";
import { framesOf } from "./agentLoop";
import { stateWords, stationsOf } from "./flowSteps";
import { RunProgress } from "./RunProgress";

export const FRAME_MS = 1100;

/** Steps through a finished run's recorded frames, one every FRAME_MS. */
function useReplay(ticket: QueueTicket) {
  const frames = useMemo(() => framesOf(ticket), [ticket]);
  const [at, setAt] = useState<number>();
  const [shown, setShown] = useState(ticket.id);
  if (shown !== ticket.id) {
    setShown(ticket.id);
    setAt(undefined);
  }
  const playing = at !== undefined;
  useEffect(() => {
    if (!playing) return;
    const tick = setInterval(() => {
      setAt((was) => {
        const next = (was ?? 0) + 1;
        return next < frames.length ? next : undefined;
      });
    }, FRAME_MS);
    return () => {
      clearInterval(tick);
    };
  }, [playing, frames.length]);
  const frame = at === undefined ? undefined : frames.at(at);
  return {
    frame,
    play: () => {
      setAt(0);
    },
    stop: () => {
      setAt(undefined);
    },
  };
}

/** One ticket's route through the agent, drawn as it travels it, with the same
 * in plain words beside it. */
export function RunFlow(
  props: Readonly<{
    ticket: QueueTicket;
    /** The whole batch, so each station can say how many tickets are there. */
    tickets: QueueTicket[];
    bar: number;
    onOpen: (id: string) => void;
  }>,
) {
  const { ticket, bar } = props;
  const waiting = ticket.state === "review";
  const replay = useReplay(ticket);
  const shown = replay.frame?.ticket ?? ticket;
  const finished = ticket.state === "review" || ticket.state === "closed";
  const canReplay = finished && ticket.calls.length > 0;
  return (
    <section className="run" aria-label="The agent at work">
      <div className="run-flow">
        <p className="run-title">{`${ticket.id} · ${ticket.title}`}</p>
        <AgentFlow
          ticket={shown}
          tickets={replay.frame ? [] : props.tickets}
          bar={bar}
          active={replay.frame?.active}
        />
        <ol className="flow sr-only" aria-label="Route">
          {stationsOf(ticket, bar).map((node) => (
            <li key={node.key} className={`flow-node flow-${node.state}`}>
              <span className="flow-box">
                <span className="flow-label">{node.label}</span>
                {node.found && <span className="flow-found">{node.found}</span>}
                <span className="sr-only">, {stateWords[node.state]}</span>
              </span>
              {node.exit && (
                <span
                  className={node.exit.taken ? "flow-exit taken" : "flow-exit"}
                >
                  {node.exit.label}
                </span>
              )}
            </li>
          ))}
        </ol>
        <div className="run-actions">
          {ticket.decision && (
            <button
              type="button"
              className={waiting ? "primary" : undefined}
              onClick={() => {
                props.onOpen(ticket.id);
              }}
            >
              {waiting ? "Review the decision" : "Open the decision"}
            </button>
          )}
          {canReplay && (
            <button
              type="button"
              className="replay"
              onClick={replay.frame ? replay.stop : replay.play}
            >
              {replay.frame ? (
                <RiStopFill aria-hidden="true" />
              ) : (
                <RiPlayFill aria-hidden="true" />
              )}
              {replay.frame ? "Stop the replay" : "Replay the run"}
            </button>
          )}
          <span className="quiet replay-note" aria-live="polite">
            {replay.frame
              ? "Replaying from the record. No model is called."
              : ""}
          </span>
        </div>
      </div>
      <RunProgress ticket={shown} bar={bar} />
    </section>
  );
}

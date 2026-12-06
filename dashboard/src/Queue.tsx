import { useCallback, useEffect, useState } from "react";
import { api, type QueueTicket, type QueueView } from "./api";
import { QueueDetail } from "./QueueDetail";
import { francs, rappen, seconds } from "./format";
import { Board } from "./QueueBoard";
import { RunFlow } from "./RunFlow";
import { followed } from "./flowSteps";
import { MetricCard, type MetricPoint } from "./MetricCard";

const POLL_MS = 1000;

const VERDICT: Record<string, string> = {
  approved: "Approved",
  corrected: "Rerouted",
  rejected: "Rejected",
};

/** Each ticket's value for one figure, for the bars under it. */
function pointsOf(
  tickets: QueueTicket[],
  read: (t: QueueTicket) => number | null | undefined,
  text: (value: number) => string,
): MetricPoint[] {
  return tickets.flatMap((t) => {
    const value = read(t);
    return value === null || value === undefined
      ? []
      : [{ id: t.id, value, text: text(value) }];
  });
}

function Value({ view }: Readonly<{ view: QueueView }>) {
  const { value, tickets } = view;
  const reviewed = tickets.flatMap((t) =>
    t.review
      ? [
          {
            id: t.id,
            value: 1,
            text: VERDICT[t.review.verdict] ?? t.review.verdict,
            tone: t.review.verdict,
          },
        ]
      : [],
  );
  return (
    <section className="value" aria-label="How the batch went">
      <dl className="figures metrics">
        <MetricCard
          label="Approved unchanged"
          value={`${value.approved.toString()} of ${value.reviewed.toString()}`}
          points={reviewed}
          hint="Each bar is a review: approved, rerouted or rejected."
        />
        <MetricCard
          label="Review time per ticket"
          value={seconds(value.review_seconds)}
          points={pointsOf(tickets, (t) => t.review?.seconds, seconds)}
          hint="Each bar is how long a technician took."
        />
        <MetricCard
          label="Agent time per ticket"
          value={seconds(value.agent_seconds)}
          points={pointsOf(tickets, (t) => t.agent_seconds, seconds)}
          hint="Each bar is how long the agent took."
        />
        <MetricCard
          label="Model cost"
          value={rappen(value.model_cost_chf)}
          points={pointsOf(tickets, (t) => t.cost_chf, rappen)}
          hint="Each bar is what a ticket's model calls cost."
        />
      </dl>
      <p className="caption">
        What this work is worth in francs, with any mistakes that slipped
        through priced, is in the ROI Calculator, under Start here.
      </p>
    </section>
  );
}

/** An empty board, after Kokonut UI's "Empty State" (MIT, kokonutui.com): a
 * drawing of the cards that will arrive, and the two ways they do. */
function EmptyBoard() {
  return (
    <div className="empty-board">
      <div className="empty-drawing" aria-hidden="true">
        <span className="empty-card left" />
        <span className="empty-card right" />
        <span className="empty-card front">
          <span className="empty-stripe" />
          <span className="empty-line" />
          <span className="empty-line short" />
        </span>
      </div>
      <p className="empty-title">No tickets on the board</p>
      <p className="caption">
        The board is empty. Open a ticket in the Assistant that it can&apos;t
        close, or load a batch to watch the agent work through one.
      </p>
    </div>
  );
}

/** The button that takes a batch from the service desk, with its price. */
function Load(
  props: Readonly<{ view?: QueueView; busy: boolean; onLoad: () => void }>,
) {
  const { view } = props;
  return (
    <div className="load">
      <button
        type="button"
        className="primary"
        disabled={!view || props.busy || view.at_desk === 0}
        onClick={props.onLoad}
      >
        {view
          ? `Load ${view.batch_size.toString()} tickets from the service desk`
          : "Load tickets from the service desk"}
      </button>
      {view && (
        <small className="quiet">
          {view.at_desk} waiting at the desk.{" "}
          {view.batch_estimate_chf === null
            ? "This model has no price, so a batch can't start."
            : `About ${francs(view.batch_estimate_chf)} in model calls, capped at ${francs(view.batch_cap_chf)}.`}
        </small>
      )}
    </div>
  );
}

/** The board. `focus` is a ticket to open as soon as it's read, such as one the
 * Assistant just sent here. */
export function Queue({ focus }: Readonly<{ focus?: string }>) {
  const [view, setView] = useState<QueueView>();
  const [selected, setSelected] = useState<string>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  const refresh = useCallback(async () => {
    try {
      const next = await api.queue();
      setView(next);
      return next;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      return undefined;
    }
  }, []);

  useEffect(() => {
    let current = true;
    api
      .queue()
      .then((next) => {
        if (current) setView(next);
      })
      .catch((reason: unknown) => {
        if (current) setError(String(reason).replace(/^Error: /, ""));
      });
    return () => {
      current = false;
    };
  }, []);

  useEffect(() => {
    if (!focus) return;
    let current = true;
    api
      .queue()
      .then((next) => {
        if (!current) return;
        setView(next);
        setSelected(focus);
      })
      .catch((reason: unknown) => {
        if (current) setError(String(reason).replace(/^Error: /, ""));
      });
    return () => {
      current = false;
    };
  }, [focus]);

  const active = view ? view.counts.queued + view.counts.working > 0 : false;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => {
      clearInterval(timer);
    };
  }, [active, refresh]);

  async function load() {
    setLoading(true);
    setError(undefined);
    try {
      setView(await api.loadBatch());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoading(false);
    }
  }

  // After a decision, move straight on to the next ticket that needs one.
  async function decided(ticket: QueueTicket) {
    const fresh = await refresh();
    const next = fresh?.tickets.find((t) => t.state === "review");
    setSelected(next?.id ?? ticket.id);
  }

  const current = view?.tickets.find((t) => t.id === selected);
  const live = view ? followed(view.tickets, selected) : undefined;

  return (
    <div className="queue">
      <section className="queue-head" aria-label="Service desk">
        <div>
          <h2>Waiting for a technician</h2>
          <p className="caption">
            Tickets the Assistant couldn&apos;t close arrive here with what it
            found, and so do batches from the CorpLabs service desk, which the
            agent works first. Either way it only proposes, and a technician
            makes the call. Nothing runs before that.
          </p>
        </div>
        <Load view={view} busy={loading || active} onLoad={() => void load()} />
      </section>
      {error && (
        <p className="notice alert" role="alert">
          {error}
        </p>
      )}
      {view && (
        <>
          {live && (
            <RunFlow
              ticket={live}
              tickets={view.tickets}
              bar={view.match_bar}
              onOpen={setSelected}
            />
          )}
          <Value view={view} />
          {view.tickets.length === 0 ? (
            <EmptyBoard />
          ) : (
            <div className={current ? "board open" : "board"}>
              <div className="board-main">
                {!current && (
                  <p className="caption">
                    Choose a ticket to see the agent&apos;s work and decide.
                  </p>
                )}
                <Board
                  tickets={view.tickets}
                  selected={selected}
                  onSelect={setSelected}
                />
              </div>
              {current && (
                <aside className="detail drawer" aria-label="Ticket">
                  <button
                    type="button"
                    className="link close"
                    onClick={() => {
                      setSelected(undefined);
                    }}
                  >
                    Close
                  </button>
                  <QueueDetail
                    key={current.id}
                    ticket={current}
                    queues={view.queues}
                    onDecided={(ticket) => void decided(ticket)}
                  />
                </aside>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

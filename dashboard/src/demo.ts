/* The demo: the same dashboard, built with `--mode demo`, answering from
   snapshots of the API instead of the API itself. `backend/export_demo.py`
   writes them; `docs/DECISIONS.md` says why the demo works this way.

   Reads come from `demo/<path>.json`. The few writes replay what was recorded:
   an Assistant example plays its run back with its timing, loading a batch
   plays the board back, and a review is kept in the page. Nothing reaches a
   server, a model or a record, and the header says so. */
import type { QueueTicket, QueueView, ReviewBody } from "./api";
import type { Gate, Run } from "./run";

export const DEMO = import.meta.env.MODE === "demo";

/** One moment of a recording, `at` milliseconds after it started. */
export interface Frame<T> {
  at: number;
  value: T;
}

/** An Assistant run as recorded: its frames, then where each answer at its
 * gate led, keyed `gate:approved`, such as `fix:true`. */
export interface Recording {
  frames: Frame<Run>[];
  answers: Record<string, Recording>;
}

export interface AssistantRecording extends Recording {
  example_id: string;
  text: string;
  requester: string;
}

export const NOT_RECORDED =
  "The demo replays its examples. Pick one of them, or run FirstLine yourself to ask your own.";
export const LIVE_ONLY =
  "This needs the live API. The demo replays recorded runs and changes nothing.";

/** The frame a recording is on, `elapsed` milliseconds in. */
export function frameAt<T>(frames: Frame<T>[], elapsed: number): T {
  let value = frames[0].value;
  for (const frame of frames) if (frame.at <= elapsed) value = frame.value;
  return value;
}

/** A review kept in the page, worded as what would have happened. */
export function reviewed(ticket: QueueTicket, body: ReviewBody): QueueTicket {
  return {
    ...ticket,
    state: "closed",
    review: {
      verdict: body.verdict,
      seconds: body.seconds,
      queue: body.queue ?? null,
      note: body.note ?? "",
      outcome: { detail: "Recorded in this demo only. Nothing ran." },
      at: new Date().toISOString(),
    },
  };
}

type Load = (path: string) => Promise<unknown>;

/** Replays recordings against the clock. `now` and `load` are swappable for tests. */
export function demoServer(
  load: Load,
  now: () => number = () => performance.now(),
) {
  const playing = new Map<string, { node: Recording; start: number }>();
  let board: { frames: Frame<QueueView>[]; start: number } | undefined;
  const reviews = new Map<string, QueueTicket>();

  const withReviews = (view: QueueView): QueueView => ({
    ...view,
    tickets: view.tickets.map((t) => reviews.get(t.id) ?? t),
  });

  const play = (node: Recording): Run => {
    const run = node.frames[0].value;
    playing.set(run.id, { node, start: now() });
    return run;
  };

  async function triage(body: { text: string; ticket_id?: string }) {
    const all = (await load("assistant")) as AssistantRecording[];
    const found =
      all.find((r) => body.ticket_id && r.example_id === body.ticket_id) ??
      all.find((r) => r.text.trim() === body.text.trim());
    if (!found) throw new Error(NOT_RECORDED);
    return play(found);
  }

  function readRun(id: string): Run {
    const run = playing.get(id);
    if (!run) throw new Error(NOT_RECORDED);
    return frameAt(run.node.frames, now() - run.start);
  }

  function answer(id: string, gate: Gate, approved: boolean): Run {
    const run = playing.get(id);
    const next = run?.node.answers[`${gate}:${String(approved)}`];
    if (!next) throw new Error(NOT_RECORDED);
    return play(next);
  }

  async function queue(): Promise<QueueView> {
    if (!board) return withReviews((await load("queue")) as QueueView);
    return withReviews(frameAt(board.frames, now() - board.start));
  }

  async function loadBatch(): Promise<QueueView> {
    const frames = (await load("queue/batch")) as Frame<QueueView>[];
    board = { frames, start: now() };
    return queue();
  }

  async function review(id: string, body: ReviewBody) {
    const view = await queue();
    const ticket = view.tickets.find((t) => t.id === id);
    if (!ticket) throw new Error(LIVE_ONLY);
    const done = reviewed(ticket, body);
    reviews.set(id, done);
    return done;
  }

  /** Answers one API call the way the API would, from the recordings. */
  return async function handle(url: string, init?: RequestInit) {
    const path = url.replace(/^\/api\//, "");
    if (init?.method !== "POST") {
      if (path === "queue") return queue();
      const run = /^runs\/(.+)$/.exec(path);
      if (run) return readRun(run[1]);
      return load(path);
    }
    const body = JSON.parse(
      typeof init.body === "string" ? init.body : "{}",
    ) as Record<string, unknown>;
    if (path === "triage") {
      return triage(body as { text: string; ticket_id?: string });
    }
    const gate = /^runs\/(.+)\/answer$/.exec(path);
    if (gate) {
      return answer(gate[1], body.gate as Gate, body.approved === true);
    }
    if (path === "queue/load") return loadBatch();
    const review_ = /^queue\/tickets\/(.+)\/review$/.exec(path);
    if (review_) return review(review_[1], body as unknown as ReviewBody);
    throw new Error(LIVE_ONLY);
  };
}

/** Reads a snapshot the demo was built with. */
export async function loadSnapshot(path: string): Promise<unknown> {
  const response = await fetch(`${import.meta.env.BASE_URL}demo/${path}.json`);
  if (!response.ok) throw new Error(LIVE_ONLY);
  return response.json();
}

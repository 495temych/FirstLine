import { expect, it } from "vitest";
import {
  demoServer,
  frameAt,
  LIVE_ONLY,
  NOT_RECORDED,
  type AssistantRecording,
} from "./demo";
import type { QueueView } from "./api";
import type { Run } from "./run";
import { queueTicket } from "./test-data";

const run = (id: string, status: Run["status"]) => ({ id, status }) as Run;

const recording: AssistantRecording = {
  example_id: "INC-1",
  text: "I'm locked out",
  requester: "s.keller",
  frames: [
    { at: 0, value: run("r1", "running") },
    { at: 500, value: run("r1", "waiting") },
  ],
  answers: {
    "confirm_ticket:true": {
      frames: [{ at: 0, value: run("r2", "done") }],
      answers: {},
    },
  },
};

const empty = { tickets: [] } as unknown as QueueView;
const worked = { tickets: [queueTicket] } as unknown as QueueView;

function setUp() {
  let clock = 0;
  const files: Record<string, unknown> = {
    assistant: [recording],
    queue: empty,
    "queue/batch": [
      { at: 0, value: { tickets: [{ ...queueTicket, state: "queued" }] } },
      { at: 1000, value: worked },
    ],
    safety: { rules: [] },
  };
  const handle = demoServer(
    (path) => Promise.resolve(files[path]),
    () => clock,
  );
  const post = (url: string, body: object) =>
    handle(url, { method: "POST", body: JSON.stringify(body) });
  return {
    handle,
    post,
    tick: (ms: number) => {
      clock += ms;
    },
  };
}

it("finds the frame a recording is on", () => {
  const frames = [
    { at: 0, value: "a" },
    { at: 100, value: "b" },
  ];
  expect(frameAt(frames, 50)).toBe("a");
  expect(frameAt(frames, 100)).toBe("b");
});

it("reads a page from its snapshot", async () => {
  const { handle } = setUp();
  await expect(handle("/api/safety")).resolves.toEqual({ rules: [] });
});

it("replays an example with its timing, then where its answer led", async () => {
  const { handle, post, tick } = setUp();
  const started = (await post("/api/triage", {
    text: "anything",
    ticket_id: "INC-1",
  })) as Run;
  expect(started.status).toBe("running");
  tick(600);
  expect(((await handle("/api/runs/r1")) as Run).status).toBe("waiting");
  const answered = (await post("/api/runs/r1/answer", {
    gate: "confirm_ticket",
    approved: true,
  })) as Run;
  expect(answered.status).toBe("done");
  await expect(
    post("/api/runs/r2/answer", { gate: "confirm_ticket", approved: false }),
  ).rejects.toThrow(NOT_RECORDED);
});

it("matches a short request by its text and refuses one it never heard", async () => {
  const { post } = setUp();
  await expect(
    post("/api/triage", { text: " I'm locked out " }),
  ).resolves.toEqual(run("r1", "running"));
  await expect(post("/api/triage", { text: "Something new" })).rejects.toThrow(
    NOT_RECORDED,
  );
  await expect(setUp().handle("/api/runs/unknown")).rejects.toThrow(
    NOT_RECORDED,
  );
});

it("plays a batch back and keeps a review in the page", async () => {
  const { handle, post, tick } = setUp();
  expect(((await handle("/api/queue")) as QueueView).tickets).toEqual([]);
  const loaded = (await post("/api/queue/load", {})) as QueueView;
  expect(loaded.tickets[0].state).toBe("queued");
  tick(1000);
  const ticket = (await post(`/api/queue/tickets/${queueTicket.id}/review`, {
    verdict: "approve",
    seconds: 12,
  })) as QueueView["tickets"][number];
  expect(ticket.state).toBe("closed");
  expect(ticket.review?.outcome.detail).toMatch(/demo only/);
  const after = (await handle("/api/queue")) as QueueView;
  expect(after.tickets[0].review?.verdict).toBe("approve");
  await expect(
    post("/api/queue/tickets/NOPE/review", { verdict: "approve", seconds: 1 }),
  ).rejects.toThrow(LIVE_ONLY);
});

it("says what only the live API can do", async () => {
  const { post } = setUp();
  await expect(post("/api/retrieval/search", { text: "vpn" })).rejects.toThrow(
    LIVE_ONLY,
  );
});

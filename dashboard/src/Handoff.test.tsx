import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Action } from "./Action";
import { OpenInQueue } from "./openInQueue";
import { Queue } from "./Queue";
import {
  assistantTicket,
  baseRun,
  emptyQueue,
  queueTicket,
  result,
} from "./test-data";

const board = {
  ...emptyQueue,
  tickets: [queueTicket, assistantTicket],
  counts: { queued: 0, working: 0, review: 2, closed: 0, failed: 0 },
};

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(board)))),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows a confirmed ticket leaving for the Queue, and follows it there", () => {
  const open = vi.fn();
  render(
    <OpenInQueue.Provider value={open}>
      <Action
        run={{
          ...baseRun,
          path: "ESCALATE",
          pending: null,
          human_decision: { ticket: true },
          tool_result: { ...result, ticket_number: "INC1234567" },
        }}
        busy={false}
        onAnswer={vi.fn()}
      />
    </OpenInQueue.Provider>,
  );
  expect(
    screen.getByText(
      /Ticket INC1234567 created \(simulated\) and sent to the Queue/,
    ),
  ).toBeDefined();
  const way = within(
    screen.getByRole("list", { name: "Where the ticket goes" }),
  );
  expect(way.getByText("A technician checks it in the Queue")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "See it in the Queue" }));
  expect(open).toHaveBeenCalledWith("INC1234567");
});

it("opens the ticket the Assistant sent, marked as the Assistant's", async () => {
  render(<Queue focus="INC1234567" />);
  const drawer = within(
    await screen.findByRole("complementary", { name: "Ticket" }),
  );
  expect(
    drawer.getByRole("heading", { name: "My VPN keeps dropping" }),
  ).toBeDefined();
  expect(
    drawer.getByText(/confirmed this ticket in the Assistant/),
  ).toBeDefined();
  expect(drawer.getByText("Locked twice today")).toBeDefined();
  expect(
    drawer.getByRole("button", { name: "Confirm for SEC-INCIDENT" }),
  ).toBeDefined();
  expect(screen.getAllByText("From the Assistant")).toHaveLength(1);
});

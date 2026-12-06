import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { AuditEntry, AuditView } from "./auditView";
import { Audit } from "./Audit";

const reviewed: AuditEntry = {
  id: "INC-1",
  origin: "desk",
  at: "2026-12-06T08:00:00+00:00",
  requester: { pseudonym: "Employee 4F2A", role: "Sales, Zürich" },
  title: [{ text: "Locked out after a trip", kind: null }],
  proposed: {
    path: "AUTO_FIX",
    cause: "Repeat lockout",
    tool: "unlock_account",
    queue: null,
    reasoning: [
      { text: "Mia Keller", kind: "name" },
      { text: " was locked out three times today.", kind: null },
    ],
  },
  rule: {
    name: "sec04",
    reason: "Repeat lockouts may be a compromise.",
    code: "sec04 in agent/rules.py",
  },
  guarded: true,
  person: {
    verdict: "corrected",
    note: "Security should look",
    seconds: 40,
    queue: "SEC-INCIDENT",
    outcome: "Ticket opened for SEC-INCIDENT.",
  },
  model: {
    name: "local/qwen",
    label: "Qwen3 8B",
    region: "local",
    provider: "ollama",
    local: true,
  },
  cost_chf: 0,
  has_trace: false,
  read: [
    { text: "Mia Keller", kind: "name" },
    { text: " is locked out, mail ", kind: null },
    { text: "mia@corplabs.com", kind: "email" },
  ],
};

const waiting: AuditEntry = {
  ...reviewed,
  id: "INC-2",
  title: [{ text: "Printer jam", kind: null }],
  proposed: {
    ...reviewed.proposed,
    path: "ESCALATE",
    tool: null,
    queue: "SD-PRINT",
  },
  rule: null,
  guarded: false,
  person: null,
  model: {
    ...reviewed.model,
    name: "claude",
    label: "Claude",
    region: "US",
    local: false,
  },
  read: [{ text: "The printer jams", kind: null }],
};

const trail: AuditView = {
  entries: [reviewed, waiting],
  counts: {
    decisions: 2,
    by_person: 1,
    waiting: 1,
    overridden: 1,
    guarded: 1,
    guarded_by_person: 1,
    abroad: 1,
  },
};

let reply: object = trail;

beforeEach(() => {
  reply = trail;
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(reply)))),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("opens with who decided, counted from the record", async () => {
  render(<Audit />);
  expect(
    await screen.findByText(
      "1 of 2 decisions were made by a person, and nothing ran before one was",
    ),
  ).toBeTruthy();
  expect(screen.getByText("Read by a model outside Switzerland")).toBeTruthy();
  // Two personal details in the text the model read.
  expect(
    screen.getByText("Personal details in the tickets the model read")
      .previousElementSibling?.textContent,
  ).toBe("2");
});

it("names the requester by role and pseudonym, never by name", async () => {
  const { container } = render(<Audit />);
  await screen.findAllByText("Employee 4F2A");
  expect(container.textContent).not.toContain("Mia Keller");
  expect(container.textContent).not.toContain("mia@corplabs.com");
  expect(screen.getAllByText("Name 1").length).toBeGreaterThan(0);
});

it("shows the chain of custody, with the rule that stepped in", async () => {
  render(<Audit />);
  const detail = await screen.findByRole("article", { name: "Ticket INC-1" });
  const chain = within(detail);
  expect(chain.getByText("A rule in code stepped in")).toBeTruthy();
  expect(chain.getByText("sec04 in agent/rules.py")).toBeTruthy();
  expect(chain.getByText("“Security should look”")).toBeTruthy();
  expect(chain.getByText(/never left the building/)).toBeTruthy();
});

it("masks personal details until asked, and masks them again", async () => {
  render(<Audit />);
  const show = await screen.findByRole("button", {
    name: "Show personal details",
  });
  // The same person is Name 1 in the reasoning and in the text the model read.
  const detail = screen.getByRole("article", { name: "Ticket INC-1" });
  expect(within(detail).getAllByText("Name 1")).toHaveLength(2);
  expect(within(detail).getByText("Email 1")).toBeTruthy();
  fireEvent.click(show);
  expect(within(detail).getAllByText("Mia Keller")).toHaveLength(2);
  fireEvent.click(
    screen.getByRole("button", { name: "Mask personal details" }),
  );
  expect(screen.queryByText("Mia Keller")).toBeNull();
});

it("filters to what waits, and says nothing has run", async () => {
  render(<Audit />);
  fireEvent.click(await screen.findByRole("button", { name: "Waiting (1)" }));
  const detail = screen.getByRole("article", { name: "Ticket INC-2" });
  expect(
    within(detail).getByText(
      "Nothing has run, and nothing will until a person decides.",
    ),
  ).toBeTruthy();
  expect(within(detail).getByText(/in the US/)).toBeTruthy();
  expect(screen.queryByRole("article", { name: "Ticket INC-1" })).toBeNull();
});

it("opens the ticket picked in the table", async () => {
  render(<Audit />);
  fireEvent.click(await screen.findByRole("button", { name: "INC-2" }));
  expect(screen.getByRole("article", { name: "Ticket INC-2" })).toBeTruthy();
  expect(
    screen.getByText("No trace: tracing was off for this run."),
  ).toBeTruthy();
});

it("says so when no filter matches, or nothing is on the trail", async () => {
  reply = { ...trail, entries: [waiting] };
  const { unmount } = render(<Audit />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Overridden (0)" }),
  );
  expect(screen.getByText("No decision on the trail matches.")).toBeTruthy();
  unmount();
  reply = { ...trail, entries: [] };
  render(<Audit />);
  expect(await screen.findByText(/Nothing on the trail yet/)).toBeTruthy();
});

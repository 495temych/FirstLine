import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import {
  crowdOf,
  followed,
  progressOf,
  progressTitle,
  stationOf,
  stationsOf,
} from "./flowSteps";
import { FRAME_MS, RunFlow } from "./RunFlow";
import { callText, framesOf, logOf, toolsOf } from "./agentLoop";
import {
  closedTicket,
  escalationTicket,
  failedTicket,
  queuedTicket,
  queueTicket,
} from "./test-data";
import type { QueueTicket } from "./api";

afterEach(cleanup);

const states = (ticket: QueueTicket) =>
  Object.fromEntries(stationsOf(ticket, 0.52).map((n) => [n.key, n.state]));

it("draws each step as the agent finishes it", () => {
  const working: QueueTicket = { ...queuedTicket, state: "working" };
  expect(states(working)).toMatchObject({ search: "running", decide: "idle" });
  expect(states({ ...working, steps: ["retrieve"] })).toMatchObject({
    search: "done",
    decide: "running",
    rules: "idle",
  });
  expect(states({ ...working, steps: ["retrieve", "triage"] })).toMatchObject({
    decide: "done",
    rules: "running",
  });
});

it("holds a decided ticket at the technician's gate", () => {
  expect(states(queueTicket)).toMatchObject({
    search: "done",
    decide: "done",
    rules: "done",
    technician: "gate",
    action: "idle",
  });
  expect(states(closedTicket)).toMatchObject({
    technician: "done",
    action: "done",
  });
});

it("marks where a failed ticket stopped", () => {
  expect(states(failedTicket).search).toBe("failed");
});

it("says what each step found, with the record the agent earned", () => {
  const found = Object.fromEntries(
    stationsOf(queueTicket, 0.52).map((n) => [n.key, n.found]),
  );
  expect(found.search).toBe("vpn-access, 0.61, sure");
  expect(found.decide).toBe("Auto-fix, right 41 of 44 before");
  expect(found.rules).toBe("No rule changed it");
});

it("shows a rule taking the ticket off the main line", () => {
  const ruled: QueueTicket = {
    ...escalationTicket,
    decision: escalationTicket.decision && {
      ...escalationTicket.decision,
      rule: {
        rule: "SEC-04",
        reason: "Two lockouts in the records.",
        code: "agent/rules.py",
        proposed: {
          path: "AUTO_FIX",
          tool_name: "unlock_account",
          tool_input: null,
        },
      },
    },
  };
  const rules = stationsOf(ruled, 0.52).find((n) => n.key === "rules");
  expect(rules?.found).toBe("SEC-04 changed it");
  expect(rules?.exit).toEqual({ label: "SEC-INCIDENT", taken: true });
  expect(progressOf(ruled, 0.52).find((s) => s.key === "rules")?.detail).toBe(
    "SEC-04 changed it: Two lockouts in the records.",
  );
});

it("lists the route's steps with what each found", () => {
  const steps = progressOf(queueTicket, 0.52);
  expect(steps.map((s) => [s.state, s.detail])).toEqual([
    ["done", "Read the ticket from Anna Berg, Finance."],
    [
      "done",
      "Searched the knowledge base: vpn-access, Fix matched at 0.61, above the 0.52 bar.",
    ],
    [
      "done",
      "Proposed Auto-fix: reset_vpn_profile. Likely cause: Stale VPN profile. When it named this cause on development tickets, it was right 41 of 44 times.",
    ],
    ["done", "Checked the rules in code. None changed it."],
    ["gate", "Waiting for a technician. Nothing runs before they decide."],
    ["pending", undefined],
  ]);
  expect(progressTitle(queueTicket, steps)).toBe("Waiting for a technician");
  expect(progressTitle(queuedTicket, progressOf(queuedTicket, 0.52))).toBe(
    "Waiting for the agent",
  );
  const failed = progressOf(failedTicket, 0.52);
  expect(progressTitle(failedTicket, failed)).toMatch(/^Stopped at: /);
  expect(failed.find((s) => s.state === "error")?.detail).toMatch(
    /^Couldn't finish/,
  );
});

it("folds a closed ticket's steps into how long it worked", () => {
  render(
    <RunFlow
      ticket={closedTicket}
      tickets={[closedTicket]}
      bar={0.52}
      onOpen={() => undefined}
    />,
  );
  const head = screen.getByRole("button", { name: /steps/ });
  expect(head.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(head);
  expect(head.getAttribute("aria-expanded")).toBe("true");
});

it("follows the ticket being worked, else the next one waiting", () => {
  const working: QueueTicket = { ...queuedTicket, id: "W", state: "working" };
  expect(followed([queueTicket, working], undefined)?.id).toBe("W");
  expect(followed([closedTicket, queueTicket], undefined)?.id).toBe(
    queueTicket.id,
  );
  expect(followed([closedTicket], undefined)?.id).toBe(closedTicket.id);
  expect(followed([queueTicket, closedTicket], closedTicket.id)?.id).toBe(
    closedTicket.id,
  );
});

it("opens the decision waiting for review", () => {
  const onOpen = vi.fn();
  render(
    <RunFlow
      ticket={queueTicket}
      tickets={[queueTicket]}
      bar={0.52}
      onOpen={onOpen}
    />,
  );
  const route = screen.getByRole("list", { name: "Route" });
  expect(within(route).getByText("Technician")).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Review the decision" }));
  expect(onOpen).toHaveBeenCalledWith(queueTicket.id);
});

it("places each ticket at the station it's at", () => {
  expect(stationOf(queuedTicket, 0.52)).toBe("in");
  expect(stationOf(queueTicket, 0.52)).toBe("technician");
  expect(stationOf(failedTicket, 0.52)).not.toBe("in");
  expect(
    crowdOf([queuedTicket, queuedTicket, queueTicket, closedTicket], 0.52),
  ).toMatchObject({ in: 2, technician: 1 });
});

it("draws the route as a graph that counts the tickets at each station", () => {
  const { container } = render(
    <RunFlow
      ticket={queueTicket}
      tickets={[queuedTicket, queuedTicket, queueTicket]}
      bar={0.52}
      onOpen={() => undefined}
    />,
  );
  const graph = container.querySelector(".agent-flow");
  expect(graph?.getAttribute("aria-hidden")).toBe("true");
  // The decide station is the agent, with its four tools hanging under it.
  expect(graph?.querySelectorAll(".flow-station").length).toBe(
    stationsOf(queueTicket, 0.52).length + 1,
  );
  expect(graph?.querySelectorAll(".flow-agent")).toHaveLength(1);
  expect(graph?.querySelectorAll(".flow-tool")).toHaveLength(4);
  expect(graph?.querySelector(".flow-tool.used")?.textContent).toContain(
    "lookup_requester",
  );
  expect(graph?.textContent).toContain("2 tickets here");
  expect(graph?.textContent).toContain("1 ticket here");
});

it("reads the loop's calls as the agent's log and its tools' states", () => {
  expect(callText(queueTicket.calls[0])).toBe("lookup_requester()");
  expect(
    callText({
      ...queueTicket.calls[0],
      tool: "run_check",
      input: { check: "account-lockout-source-check-long" },
    }),
  ).toBe('run_check("account-lockout-source-chec…")');
  expect(logOf(queueTicket).map((l) => l.text)).toEqual([
    "Reading the ticket and the playbooks",
    "lookup_requester()",
    "Decided: Auto-fix",
  ]);
  expect(logOf(queuedTicket).map((l) => l.state)).toEqual(["running"]);
  const working = { ...queueTicket, state: "working" as const, decision: null };
  expect(logOf(working).at(-1)?.text).toBe("Thinking");
  const failed = {
    ...queueTicket,
    calls: [{ ...queueTicket.calls[0], ok: false }],
  };
  expect(logOf(failed)[1].state).toBe("failed");
  expect(toolsOf(failed).lookup_requester).toEqual({
    state: "failed",
    count: 1,
  });
  expect(toolsOf(queueTicket, "s1").lookup_requester.state).toBe("active");
  expect(toolsOf(queueTicket).run_check).toEqual({ state: "idle", count: 0 });
});

it("replays a run frame by frame from its record", () => {
  const frames = framesOf(queueTicket);
  // The start, the search, one per lookup, then where it ended.
  expect(frames).toHaveLength(4);
  expect(frames[0].ticket.decision).toBeNull();
  expect(frames[2].active).toBe("s1");
  expect(frames.at(-1)?.ticket).toBe(queueTicket);

  vi.useFakeTimers();
  try {
    const { container } = render(
      <RunFlow
        ticket={queueTicket}
        tickets={[queueTicket]}
        bar={0.52}
        onOpen={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Replay the run" }));
    expect(screen.getByText(/No model is called/)).toBeTruthy();
    expect(container.querySelector(".flow-agent")?.className).toContain(
      "flow-idle",
    );
    act(() => {
      vi.advanceTimersByTime(FRAME_MS * 2);
    });
    expect(container.querySelector(".flow-agent")?.className).toContain(
      "flow-running",
    );
    expect(container.querySelector(".flow-tool.active")?.textContent).toContain(
      "lookup_requester",
    );
    fireEvent.click(screen.getByRole("button", { name: "Stop the replay" }));
    expect(container.querySelector(".flow-tool.active")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Replay the run" }));
    act(() => {
      vi.advanceTimersByTime(FRAME_MS * frames.length);
    });
    expect(screen.getByRole("button", { name: "Replay the run" })).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});

it("offers no replay before a run has finished", () => {
  render(
    <RunFlow
      ticket={{ ...queueTicket, state: "working" }}
      tickets={[]}
      bar={0.52}
      onOpen={() => undefined}
    />,
  );
  expect(screen.queryByRole("button", { name: "Replay the run" })).toBeNull();
});

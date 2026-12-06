import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { Run } from "./api";
import { BudgetMeter } from "./BudgetMeter";
import { monogram, sourcesOf, summaryOf } from "./evidence";
import { MetricCard } from "./MetricCard";
import { checklist } from "./steps";
import { baseRun, result } from "./test-data";
import { Thread } from "./Thread";

afterEach(cleanup);

const cited: Run = { ...baseRun, citations: { kept: ["s1"], dropped: ["s9"] } };

const show = (run: Run) =>
  render(<Thread run={run} busy={false} onAnswer={() => undefined} />);

it("sums the lookups, their time and their cost", () => {
  expect(summaryOf(baseRun, checklist(baseRun))).toBe(
    "1 lookup, 2.3 s, CHF 0.0020",
  );
});

it("lists the guide, the cited lookups, and a citation code dropped", () => {
  expect(sourcesOf(cited).map((s) => [s.kind, s.label])).toEqual([
    ["guide", "vpn"],
    ["lookup_requester", "Look up the requester"],
    ["dropped", "s9"],
  ]);
  expect(sourcesOf({ ...baseRun, retrieved: [] })).toEqual([]);
});

it("names a team by its initials", () => {
  expect(monogram("SEC-INCIDENT")).toBe("SI");
  expect(monogram("Network")).toBe("NE");
});

it("says what the agent used once it decides", () => {
  show(baseRun);
  expect(screen.getByText("Used 1 lookup, 2.3 s, CHF 0.0020")).toBeDefined();
});

it("says what the agent is on while it works", () => {
  show({ ...baseRun, status: "running", path: "", next: ["investigate"] });
  expect(screen.getByText("Working: Choose the next step")).toBeDefined();
});

it("shows a source's passage and lights the step it points at", () => {
  const { container } = show(cited);
  const chip = screen.getByRole("button", { name: "Look up the requester" });
  fireEvent.click(chip);
  expect(chip.getAttribute("aria-pressed")).toBe("true");
  expect(
    screen.getByText(
      "Finance, Zürich; 2 lockouts in 24 hours; device LT-SKELLER.",
      { selector: ".source-preview" },
    ),
  ).toBeDefined();
  expect(container.querySelector('[data-step="s1"]')?.className).toContain(
    "lit",
  );
  fireEvent.click(chip);
  expect(container.querySelector(".lit")).toBeNull();
  expect(screen.getByRole("button", { name: "s9, dropped" })).toBeDefined();
});

it("folds a fix that ran into one line that opens to its output", () => {
  show({
    ...baseRun,
    pending: null,
    status: "done",
    human_decision: { fix: true },
    tool_result: result,
  });
  const line = screen.getByRole("button", { name: /Fix ran \(simulated\)/ });
  expect(line.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(line);
  expect(line.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText(result.detail)).toBeDefined();
});

it("rings the fuller of the loop's two limits and opens a breakdown", () => {
  render(<BudgetMeter run={baseRun} limits={{ lookups: 6, chf: 0.01 }} />);
  const ring = screen.getByRole("button", {
    name: /^1 lookup, 20% of the budget/,
  });
  expect(ring.textContent).toBe("1 of 6");
  fireEvent.click(ring);
  expect(ring.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText("Look up the requester")).toBeDefined();
  expect(screen.getByText("CHF 0.0020 of CHF 0.01")).toBeDefined();
});

it("shows just the count when the limits haven't arrived", () => {
  const { container } = render(<BudgetMeter run={baseRun} limits={{}} />);
  expect(container.textContent).toBe("1");
});

it("scrubs a metric's bars to read one ticket", () => {
  render(
    <dl>
      <MetricCard
        label="Agent time"
        value="1.0 s"
        hint="Each bar is a ticket."
        points={[
          { id: "A", value: 1, text: "1.0 s" },
          { id: "B", value: 2, text: "2.0 s" },
        ]}
      />
    </dl>,
  );
  const bars = screen.getByRole("slider", { name: /Agent time/ });
  expect(bars.getAttribute("aria-valuetext")).toBe("1.0 s over 2 tickets");
  fireEvent.keyDown(bars, { key: "ArrowLeft" });
  expect(bars.getAttribute("aria-valuetext")).toBe("A: 1.0 s");
  fireEvent.keyDown(bars, { key: "End" });
  expect(screen.getByText("2.0 s")).toBeDefined();
  fireEvent.keyDown(bars, { key: "Escape" });
  expect(screen.getByText("2 tickets")).toBeDefined();
});

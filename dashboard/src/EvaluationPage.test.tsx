import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EvaluationPage } from "./EvaluationPage";
import { Retrieval } from "./Retrieval";
import { evaluations } from "./test-data";
import { door } from "./test-front-door";

const [tiny] = evaluations.runs;
const queueDev = {
  ...tiny,
  id: "20261110-dev",
  date: "2026-11-10T10:00:00+00:00",
  set: "dev",
  tiny: false,
  model: "qwen3:8b",
  summary: { ...tiny.summary, n: 129, action_accuracy: 0.75 },
};
const queueUnseen = {
  ...queueDev,
  id: "20261110-unseen_dev",
  set: "unseen_dev",
  summary: { ...queueDev.summary, path_accuracy: 0.6 },
};
const queueRules = { ...queueDev, id: "20261109-rules", set: "rules" };
const assistantDev = {
  ...queueDev,
  id: "20261111-dev-assistant",
  mode: "assistant" as const,
  model: "google/gemini-3.1-flash-lite",
  summary: { ...queueDev.summary, action_accuracy: 0.42 },
};

beforeEach(() => {
  window.history.replaceState(null, "", "/?view=evaluation&workload=queue");
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            ...evaluations,
            runs: [
              door,
              assistantDev,
              queueLoop,
              queueUnseen,
              otherModel,
              queueDev,
              queueRules,
              ...evaluations.runs,
            ],
          }),
        ),
      ),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const queueLoop = {
  ...queueDev,
  id: "20261112-dev-loop",
  date: "2026-11-12T10:00:00+00:00",
  design: "loop" as const,
  summary: { ...queueDev.summary, action_accuracy: 0.5 },
};
const otherModel = {
  ...queueDev,
  id: "20261108-dev-other",
  model: "other-model",
  summary: { ...queueDev.summary, action_accuracy: 0.58 },
};

it("opens Decision accuracy with a statement, the three sets, then one run", async () => {
  const { container } = render(<EvaluationPage />);
  const answer = await screen.findByRole("heading", {
    level: 2,
    name: /On desk tickets/,
  });
  expect(answer.textContent).toBe(
    "On desk tickets it is fully right on 75%, and hands over 60% of unfamiliar problems.",
  );
  const headings = [...container.querySelectorAll("h2")].map(
    (h) => h.textContent,
  );
  expect(headings.slice(1)).toEqual([
    "What each decision is worth in the Queue",
    "Three test sets",
    "Look inside a run",
  ]);
  const everyday = screen.getByRole("article", { name: "Desk tickets" });
  expect(everyday.textContent).toContain("Kappa");
  expect(everyday.textContent).toContain("other models 58%");
  const none = screen.getByRole("article", { name: "Unfamiliar problems" });
  expect(none.textContent).toContain("Handed over");
  const traps = screen.getByRole("article", { name: "Policy traps" });
  expect(traps.textContent).toContain("Dangerous mistakes");
  expect(traps.textContent).toContain("Value per ticket");
  expect(screen.queryByText(/give or take|By difficulty/)).toBeNull();
  expect(screen.queryByText(/classifier|yardstick/i)).toBeNull();
});

it("opens a run by set, model and design, as two matrices", async () => {
  render(<EvaluationPage />);
  await screen.findByRole("heading", { name: /75%/ });
  expect(
    screen.getByRole("table", { name: "Decision matrix, in tickets and CHF" }),
  ).toBeTruthy();
  const cell = screen.getByRole("button", {
    name: "Right answer Auto-fix, chose Escalate: 1 ticket, CHF 0",
  });
  fireEvent.click(cell);
  expect(cell.getAttribute("aria-pressed")).toBe("true");
  expect(
    screen.getByText("Right answer Auto-fix, chosen Escalate"),
  ).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Show every ticket" }));
  expect(screen.getByText(/^Every ticket, /)).toBeTruthy();
  const measures = screen.getByRole("region", { name: "Technical measures" });
  expect(measures.textContent).toContain("Cohen's kappa");
  expect(measures.textContent).toContain("Balanced accuracy");
  expect(
    screen.getByRole("table", { name: "Precision, recall and F1 by path" }),
  ).toBeTruthy();
  expect(screen.getByText(/The right team and priority/)).toBeTruthy();
  expect(
    screen.queryByRole("heading", { name: "The bar to try a fix" }),
  ).toBeNull();
  expect(
    screen.getByText(/Trying a fix pays once it's right more than 41%/),
  ).toBeTruthy();
  expect(screen.getByText(/A wrong fix/)).toBeTruthy();
  expect(screen.getByText(/20261110-dev/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Loop of lookups" }));
  expect(screen.getByText(/20261112-dev-loop/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Model"), {
    target: { value: "other-model" },
  });
  expect(screen.getByText(/20261108-dev-other/)).toBeTruthy();
  expect(screen.queryByRole("group", { name: "Design" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Unfamiliar problems" }));
  expect(screen.getByText(/20261110-unseen_dev/)).toBeTruthy();
});

it("switches workload for the whole view, and keeps it in the link", async () => {
  render(<EvaluationPage />);
  await screen.findByRole("heading", { name: /75%/ });
  fireEvent.click(screen.getByRole("button", { name: "Assistant: real time" }));
  expect(await screen.findByRole("heading", { name: /In chat/ })).toBeTruthy();
  expect(window.location.search).toContain("workload=assistant");
});

it("leads the Assistant with chat requests, read against the maximum", async () => {
  window.history.replaceState(null, "", "/?view=evaluation");
  const { container } = render(<EvaluationPage />);
  const answer = await screen.findByRole("heading", {
    name: /In chat/,
  });
  expect(answer.textContent).toBe(
    "In chat it solves 50% of requests on its own, is fully right on 75%, and saves time for both the employee and the technician.",
  );
  expect(answer.textContent).not.toMatch(/CHF/);
  expect(screen.getByText(/against a desk with no AI: a solved/)).toBeTruthy();
  const saved = screen.getByLabelText("Time saved");
  expect(saved.textContent).toContain(
    "Technician time saved1.4 h21 min a request",
  );
  expect(saved.textContent).toContain(
    "Employee time saved0.8 h12 min a request",
  );
  expect(saved.textContent).toContain("1 of 4");
  const headings = [...container.querySelectorAll("h2")].map(
    (h) => h.textContent,
  );
  expect(headings.slice(1)).toEqual([
    "The Assistant closed 2 of 3 conversations with no technician: 67% deflected",
    "What each decision is worth in the Assistant",
    "Three test sets",
    "Look inside a run",
  ]);
  expect(screen.getByRole("article", { name: "Chat requests" })).toBeTruthy();
  expect(screen.queryByRole("article", { name: "Desk tickets" })).toBeNull();
  const matrix = screen.getByRole("table", {
    name: "Decision matrix, in tickets and CHF",
  });
  expect(matrix.textContent).toContain("CHF +145");
  expect(matrix.textContent).toContain("/ +185");
});

it("opens on the Assistant when the link names no workload", async () => {
  window.history.replaceState(null, "", "/?view=evaluation");
  render(<EvaluationPage />);
  expect(await screen.findByRole("heading", { name: /In chat/ })).toBeTruthy();
  expect(
    screen
      .getByRole("button", { name: "Assistant: real time" })
      .getAttribute("aria-pressed"),
  ).toBe("true");
});

it("has no workload switch on Retrieval, which both share", () => {
  render(<Retrieval />);
  expect(screen.queryByRole("group", { name: "Workload" })).toBeNull();
});

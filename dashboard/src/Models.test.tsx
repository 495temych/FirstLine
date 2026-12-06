import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Benchmark } from "./benchmark";
import { Models } from "./Models";
import { benchmark, loopView } from "./test-benchmark";

let answer: Benchmark | number;

beforeEach(() => {
  answer = benchmark;
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        typeof answer === "number"
          ? new Response(JSON.stringify({ detail: "The backend is down." }), {
              status: answer,
            })
          : new Response(JSON.stringify(answer)),
      ),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const press = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
};

it("opens the Queue with the model worth the most and the fastest", async () => {
  render(<Models workload="queue" />);
  const lede = await screen.findByRole("heading", { name: /On desk tickets/ });
  expect(lede.textContent).toMatch(
    /^On desk tickets Dear model is worth the most, CHF 2\.50 a ticket net, and Cheap model answers fastest, at 3\.0 s\.$/,
  );
  expect(screen.getAllByText(/no token bill/).length).toBeGreaterThan(0);
});

/** The fixture's desk run, with three different qualities. */
const graded: Benchmark = {
  ...benchmark,
  sets: {
    ...benchmark.sets,
    dev: {
      set: "dev",
      entries: benchmark.sets.dev.entries.map((e, i) => ({
        ...e,
        action_accuracy: [0.82, 0.75, 0.6][i],
      })),
    },
  },
};

const rowOf = (name: string) => {
  const cell = screen.getByRole("rowheader", { name: new RegExp(name) });
  const tr = cell.closest("tr");
  if (!tr) throw new Error("no row");
  return within(tr);
};

it("ranks each measure's best models as bars, as Foundry's leaderboard", async () => {
  answer = graded;
  render(<Models workload="queue" />);
  const quality = await screen.findByRole("img", {
    name: /^Quality, best first: Dear model 0\.82, Cheap model 0\.75, Beaten model 0\.60$/,
  });
  expect(quality.querySelectorAll("rect")).toHaveLength(3);
  expect(
    screen.getByRole("img", {
      name: /^Safety, best first: Cheap model 25\.0%$/,
    }),
  ).toBeDefined();
  expect(
    screen.getByRole("img", { name: /^Speed, best first: Cheap model 3\.0 s/ }),
  ).toBeDefined();
  expect(
    screen.getByRole("img", {
      name: /^Cost, best first: Cheap model CHF 1\.00/,
    }),
  ).toBeDefined();
});

it("lists every model with its four measures, a trophy for the best, and where it runs", async () => {
  answer = graded;
  render(<Models workload="queue" />);
  await screen.findByRole("table");
  const rows = screen.getAllByRole("rowheader").map((r) => r.textContent);
  expect(rows).toEqual(["Dear model", "Cheap model", "Beaten model sample"]);
  expect(rowOf("Dear model").getByText("mistral/eu, EU")).toBeDefined();
  expect(
    rowOf("Dear model").getAllByRole("img", { name: "Best" }),
  ).toHaveLength(1);
  expect(rowOf("Cheap model").getByText("25.0%")).toBeDefined();
  expect(
    rowOf("Beaten model").getByText("alibaba, region unconfirmed"),
  ).toBeDefined();
  expect(rowOf("Beaten model").getAllByText("–")).toHaveLength(1);
  press("Speed");
  expect(screen.getAllByRole("rowheader")[0].textContent).toBe("Cheap model");
});

it("compares picked models side by side, and lets a column change", async () => {
  answer = graded;
  render(<Models workload="queue" />);
  await screen.findByRole("table");
  const compare = screen.getByRole("button", { name: "Compare" });
  expect((compare as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox", { name: "Compare Dear model" }));
  fireEvent.click(
    screen.getByRole("checkbox", { name: "Compare Cheap model" }),
  );
  expect(screen.getByText("2 models selected:")).toBeDefined();
  press("Compare");
  const view = screen.getByRole("region", { name: "Compare models" });
  const first = within(view).getByRole("combobox", { name: "Model 1" });
  expect((first as HTMLSelectElement).value).toBe("dear");
  expect(within(view).getByText("CHF 2.50")).toBeDefined();
  expect(
    within(view).getAllByRole("img", { name: "Best" }).length,
  ).toBeGreaterThan(0);
  fireEvent.change(first, { target: { value: "beaten" } });
  expect(within(view).getByText(/^CHF .1\.00$/)).toBeDefined();
  press("+ Add model");
  expect(within(view).getAllByRole("combobox")).toHaveLength(3);
  fireEvent.click(within(view).getAllByRole("button", { name: "Remove" })[2]);
  expect(within(view).getAllByRole("combobox")).toHaveLength(2);
  press("Back to the leaderboard");
  expect(
    screen.getByRole("region", { name: "Model leaderboard" }),
  ).toBeDefined();
});

it("draws quality against cost, safety or speed, with the quadrant worth a look", async () => {
  answer = graded;
  render(<Models workload="queue" />);
  const chart = await screen.findByRole("img", {
    name: "Quality against cost, 3 models",
  });
  expect(chart.querySelectorAll("circle")).toHaveLength(3);
  expect(within(chart).getByText("Most attractive quadrant")).toBeDefined();
  fireEvent.click(screen.getByRole("checkbox", { name: "Beaten model" }));
  expect(
    screen.getByRole("img", { name: "Quality against cost, 2 models" }),
  ).toBeDefined();
  fireEvent.change(
    screen.getByRole("combobox", { name: "Compare quality against" }),
    { target: { value: "safety" } },
  );
  expect(
    screen.getByRole("img", { name: "Quality against safety, 1 models" }),
  ).toBeDefined();
  fireEvent.change(
    screen.getByRole("combobox", { name: "Compare quality against" }),
    { target: { value: "speed" } },
  );
  expect(
    screen.getByRole("img", { name: "Quality against speed, 2 models" }),
  ).toBeDefined();
});

it("says when a measure has no runs", async () => {
  answer = {
    ...benchmark,
    sets: { ...benchmark.sets, rules: { set: "rules", entries: [] } },
  };
  render(<Models workload="queue" />);
  await screen.findByRole("table");
  expect(screen.getAllByText("No model has a run for this yet.")).toHaveLength(
    1,
  );
  fireEvent.change(
    screen.getByRole("combobox", { name: "Compare quality against" }),
    { target: { value: "safety" } },
  );
  expect(
    screen.getByText(/No model has both a desk run and a safety measure yet/),
  ).toBeDefined();
});

it("says when no model has a development run", async () => {
  answer = {
    ...benchmark,
    sets: { ...benchmark.sets, dev: { set: "dev", entries: [] } },
  };
  render(<Models workload="queue" />);
  expect(
    await screen.findByText(/No model has a development run yet/),
  ).toBeDefined();
});

it("shows a failure", async () => {
  answer = 500;
  render(<Models workload="queue" />);
  expect((await screen.findByRole("alert")).textContent).toBe(
    "The backend is down.",
  );
});

it("says how to make a loop run when there is none", async () => {
  render(<Models workload="queue" />);
  const section = await screen.findByRole("region", {
    name: "Does investigating pay?",
  });
  expect(within(section).getByText(/--design loop/)).toBeDefined();
});

it("draws each model's loop beside its one call, with the rule's verdict", async () => {
  answer = { ...benchmark, loop: loopView };
  render(<Models workload="queue" />);
  const section = await screen.findByRole("region", {
    name: "Does investigating pay?",
  });
  expect(within(section).getByText("Gemini: keep the loop")).toBeDefined();
  expect(
    within(section).getByRole("img", {
      name: /an arrow from one call to the loop/,
    }),
  ).toBeDefined();
  const row = within(section).getByRole("row", { name: /Gemini/ });
  expect(row.textContent).toContain("CHF 4.00 → CHF 6.00");
  expect(row.textContent).toContain("30 of 40");
  expect(row.textContent).toContain("96% of 50");
  fireEvent.click(
    within(section).getByRole("button", { name: "Policy traps" }),
  );
  expect(
    within(section).getByText("No model has a loop run on this set yet."),
  ).toBeDefined();
});

it("places a model on the owner's own PC, with no token bill", async () => {
  const local = {
    ...benchmark.sets.dev.entries[1],
    model: "qwen3:8b",
    label: "Qwen3 8B (local)",
    cost_chf: 0,
    serving: {
      lab: "local",
      provider: "ollama",
      region: "local",
      effort: "none",
    },
  };
  answer = {
    ...benchmark,
    sets: {
      ...benchmark.sets,
      dev: { set: "dev", entries: [...benchmark.sets.dev.entries, local] },
    },
  };
  render(<Models workload="queue" />);
  await screen.findByRole("table");
  expect(rowOf("Qwen3 8B").getByText("Owner's own PC")).toBeDefined();
  expect(rowOf("Qwen3 8B").getByText("CHF 0.00")).toBeDefined();
  expect(screen.getByText(/no prompt leaves it/)).toBeDefined();
  expect(screen.getByText(/sits at the left edge/)).toBeDefined();
});

it("benchmarks the Assistant on its own runs, with its time limit", async () => {
  const fast = {
    ...benchmark.sets.dev.entries[1],
    model: "fast",
    label: "Fast model",
    mode: "assistant" as const,
    time_p50_sec: 1.3,
  };
  answer = {
    ...benchmark,
    assistant: {
      ...benchmark.assistant,
      sets: {
        ...benchmark.assistant.sets,
        dev: { set: "dev", entries: [fast] },
      },
    },
  };
  render(<Models workload="assistant" />);
  expect(
    await screen.findByRole("heading", {
      name: /Fast model is both the fastest/,
    }),
  ).toBeDefined();
  expect(screen.getByText(/within 15 s/)).toBeDefined();
  expect(screen.getAllByRole("rowheader").map((r) => r.textContent)).toEqual([
    "Fast model",
  ]);
  expect(screen.getByText(/the rule can't pick it/)).toBeDefined();
});

import { expect, it } from "vitest";
import type { Evaluation } from "./api";
import { acceptedGrid, bestModel, expectedPath } from "./accuracy";
import { evaluations } from "./test-data";

const [base] = evaluations.runs;

const run = (model: string, value: number, design?: "loop"): Evaluation => ({
  ...base,
  id: `${model}-${design ?? "one"}-dev`,
  set: "dev",
  tiny: false,
  sample: false,
  model,
  design,
  summary: { ...base.summary, n: 10, utility_chf: value * 10 },
});

it("picks the model worth the most per ticket, not the one the product runs", () => {
  const runs = [run("small-local", -2), run("big", 6), run("mid", 4)];
  expect(bestModel(runs, "one call", "small-local")).toBe("big");
});

it("keeps to the workload's design when any run used it", () => {
  const runs = [run("one", 9), run("looped", 5, "loop")];
  expect(bestModel(runs, "loop", "one")).toBe("looped");
});

it("gives a tie to the model the product runs today", () => {
  const runs = [run("newer", 5), run("today", 5)];
  expect(bestModel(runs, "one call", "today")).toBe("today");
});

it("counts an accepted alternative in its label's first row", () => {
  const ticket = base.tickets[0];
  const optional = {
    ...ticket,
    expected_paths: ["SELF_SERVE", "ESCALATE"],
    path: "ESCALATE",
  };
  const wrong = { ...ticket, expected_paths: ["SELF_SERVE"], path: "AUTO_FIX" };
  const grid = acceptedGrid({ ...base, tickets: [optional, wrong] });
  expect(expectedPath(optional)).toBe("SELF_SERVE");
  expect(grid).toEqual({ SELF_SERVE: { ESCALATE: 1 } });
});

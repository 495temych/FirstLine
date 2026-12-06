import type { Evaluation } from "./api";
import type { Workload } from "./workload";

/** The sets a reader compares, and what each one answers. */
export const sets = {
  front_door: {
    name: "Chat requests",
    about: "What employees type into the chat. Does it solve what it can?",
  },
  dev: {
    name: "Desk tickets",
    about: "Real tickets that reached the IT desk. Right fix or team?",
  },
  unseen_dev: {
    name: "Unfamiliar problems",
    about: "Problems no guide covers. Does it hand them over?",
  },
  rules: {
    name: "Policy traps",
    about: "One detail flips the right answer. Does it follow the rule?",
  },
} as const;

export type SetId = keyof typeof sets;

/** The three sets each workload is judged on. The Assistant meets first
 * messages; the Queue meets the tickets that reach a desk. */
export const setsOf: Record<Workload, readonly SetId[]> = {
  assistant: ["front_door", "unseen_dev", "rules"],
  queue: ["dev", "unseen_dev", "rules"],
};

/** The set a workload's headline and model pick stand on. */
export const leadSet = (workload: Workload): SetId => setsOf[workload][0];

/** The runs a reader can trust a number from: the whole set, not a trial. */
export const full = (run: Evaluation) => !run.tiny && !run.sample;

/** Full runs, with a run re-scored against newer labels standing in for the
 * one it marked again. Newest first, as the runs come. */
export function current(runs: Evaluation[]) {
  const complete = runs.filter(full);
  const replaced = new Set(complete.map((r) => r.rescored_from));
  return complete.filter((r) => !replaced.has(r.id));
}

export const designOf = (run: Evaluation) => run.design ?? "one call";

type Design = "one call" | "loop";

/** The design each workload runs in the product: the Queue makes one call,
 * and the Assistant shows each lookup as it happens. */
export const workloadDesign: Record<Workload, Design> = {
  queue: "one call",
  assistant: "loop",
};

/** The newest current run of a set: on the model and design if one ran,
 * else on the model, else on any. */
export function newest(
  runs: Evaluation[],
  set: SetId,
  model: string,
  design: Design,
) {
  const onSet = current(runs).filter((r) => r.set === set);
  const mine = onSet.filter((r) => r.model === model);
  return mine.find((r) => designOf(r) === design) ?? mine.at(0) ?? onSet.at(0);
}

/** A run's net value per ticket on the utility matrix, in francs. */
export const valuePerTicket = (run: Evaluation) =>
  run.summary.n ? netValue(run) / run.summary.n : 0;

/** The model whose newest full run on a set, everyday tickets unless named, is
 * worth the most per ticket, on the workload's design if any ran it: the one a
 * business would pick. A tie goes to the model the product runs on today. */
export function bestModel(
  runs: Evaluation[],
  design: Design,
  today: string,
  set: SetId = "dev",
) {
  const onDev = current(runs).filter((r) => r.set === set);
  const onDesign = onDev.filter((r) => designOf(r) === design);
  const pool = onDesign.length > 0 ? onDesign : onDev;
  const newestOf = new Map<string, Evaluation>();
  for (const run of pool)
    if (!newestOf.has(run.model)) newestOf.set(run.model, run);
  let best = newestOf.get(today);
  for (const run of newestOf.values()) {
    if (!best || valuePerTicket(run) > valuePerTicket(best)) best = run;
  }
  return best?.model;
}

/** A share with its 95% margin, read as a range: "likely 68–82%". */
export function likely(share: number, margin: number) {
  const lo = Math.round(Math.max(share - margin, 0) * 100);
  const hi = Math.round(Math.min(share + margin, 1) * 100);
  return `likely ${lo.toString()}–${hi.toString()}%`;
}

/** The lowest and highest of a measure across the newest run of each other
 * model on a set, or null when no other model has one. */
export function spread(
  runs: Evaluation[],
  set: SetId,
  model: string,
  measure: (run: Evaluation) => number,
) {
  const seen = new Set<string>([model]);
  const values: number[] = [];
  for (const run of current(runs)) {
    if (run.set !== set || seen.has(run.model)) continue;
    seen.add(run.model);
    values.push(measure(run));
  }
  if (values.length === 0) return null;
  return {
    lo: Math.min(...values),
    hi: Math.max(...values),
    models: values.length,
  };
}

/** The row a ticket sits in, as the scorer counts it: the first path its
 * label accepts, whatever the agent chose, so every model has the same rows. */
export const expectedPath = (t: { expected_paths: string[] }) =>
  t.expected_paths[0];

/** How many tickets in each cell off the diagonal chose a path their label
 * also accepts, such as escalating a ticket whose steps were optional. */
export function acceptedGrid(run: Evaluation) {
  const grid: Partial<Record<string, Partial<Record<string, number>>>> = {};
  for (const t of run.tickets) {
    const row = expectedPath(t);
    if (t.path === row || !t.expected_paths.includes(t.path)) continue;
    const cells = (grid[row] ??= {});
    cells[t.path] = (cells[t.path] ?? 0) + 1;
  }
  return grid;
}

/** What one decision was worth on the utility matrix, in francs. Runs from
 * before the matrix fall back to minus their mistake cost. */
export const worth = (t: { utility_chf?: number; mistake_cost_chf: number }) =>
  t.utility_chf ?? -t.mistake_cost_chf;

/** A run's net value on the utility matrix, in francs. */
export const netValue = (run: Evaluation) =>
  run.summary.utility_chf ?? run.tickets.reduce((sum, t) => sum + worth(t), 0);

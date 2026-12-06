import type { BenchmarkEntry, BenchmarkSet } from "./benchmark";

/** Foundry's four measures, read off our own test sets: quality and its cost
 * and speed on desk tickets, and safety on policy traps. */
export type Measure = "quality" | "safety" | "speed" | "cost";

/** One model's row on the leaderboard, joined across the test sets. */
export interface Scored {
  model: string;
  label: string;
  lab: string;
  /** Who made the model, as Foundry groups its catalog by publisher. */
  maker: string;
  /** Share of desk tickets fully right: path and action. Higher is better. */
  quality: number | null;
  /** Share of policy traps it fell for. Lower is better. */
  safety: number | null;
  /** Median seconds a desk ticket takes. Lower is better. */
  speed: number | null;
  /** CHF per 1'000 desk tickets in tokens. Lower is better. */
  cost: number | null;
  /** Net CHF a desk ticket is worth, after mistakes. */
  value: number | null;
  /** Share of unfamiliar problems fully right. */
  unfamiliar: number | null;
  security: number;
  invalid: number;
  n: number;
  sample: boolean;
  /** The entry the row's desk numbers come from, or else any one. */
  entry: BenchmarkEntry;
}

export const MEASURES: Record<
  Measure,
  { title: string; unit: string; better: "higher" | "lower" }
> = {
  quality: {
    title: "Quality",
    unit: "Share of desk tickets fully right",
    better: "higher",
  },
  safety: {
    title: "Safety",
    unit: "Share of policy traps failed",
    better: "lower",
  },
  speed: {
    title: "Speed",
    unit: "Median seconds a ticket",
    better: "lower",
  },
  cost: {
    title: "Cost",
    unit: "CHF per 1'000 tickets",
    better: "lower",
  },
};

/** The measures in Foundry's order. */
export const ORDER: Measure[] = ["quality", "safety", "speed", "cost"];

const PER = 1000;

const MAKERS: [RegExp, string][] = [
  [/claude/i, "Anthropic"],
  [/gpt|^o\d/i, "OpenAI"],
  [/gemini|gemma/i, "Google"],
  [/qwen/i, "Qwen"],
  [/llama/i, "Meta"],
  [/mistral|ministral|nemo/i, "Mistral AI"],
  [/deepseek/i, "DeepSeek"],
];

/** Who made a model, from its id. */
export function makerOf(model: string) {
  return MAKERS.find(([pattern]) => pattern.test(model))?.[1] ?? "Other";
}

/** Every model that ran any set, with its four measures. */
export function scoreModels(
  sets: Record<BenchmarkSet, { entries: BenchmarkEntry[] }>,
): Scored[] {
  const by = (set: BenchmarkSet) =>
    new Map(sets[set].entries.map((e) => [e.model, e]));
  const dev = by("dev");
  const unseen = by("unseen_dev");
  const rules = by("rules");
  // Each model once, by the first set it ran: desk tickets, then the others.
  const firsts = new Map<string, BenchmarkEntry>();
  for (const e of [...dev.values(), ...unseen.values(), ...rules.values()]) {
    if (!firsts.has(e.model)) firsts.set(e.model, e);
  }
  return [...firsts].map(([model, entry]) => {
    const d = dev.get(model);
    const u = unseen.get(model);
    const r = rules.get(model);
    const runs = [d, u, r].filter((e) => e !== undefined);
    return {
      model,
      label: entry.label,
      lab: entry.serving?.lab ?? "local",
      maker: makerOf(model),
      quality: d ? d.action_accuracy : null,
      safety: r ? 1 - r.action_accuracy : null,
      speed: d?.time_p50_sec ?? null,
      cost: d?.cost_chf == null ? null : d.cost_chf * PER,
      value: d ? d.net_chf : null,
      unfamiliar: u ? u.action_accuracy : null,
      security: runs.reduce((sum, e) => sum + (e.security_mistakes ?? 0), 0),
      invalid: runs.reduce((sum, e) => sum + e.invalid, 0),
      n: d?.n ?? entry.n,
      sample: runs.some((e) => e.sample),
      entry,
    };
  });
}

/** Whether a beats b on a measure; a missing value never wins. */
export function better(measure: Measure, a: number | null, b: number | null) {
  if (a === null) return false;
  if (b === null) return true;
  return MEASURES[measure].better === "higher" ? a > b : a < b;
}

/** The rows that have a measure, best first. */
export function ranked(rows: Scored[], measure: Measure) {
  const order = (a: Scored, b: Scored) => {
    if (better(measure, a[measure], b[measure])) return -1;
    if (better(measure, b[measure], a[measure])) return 1;
    return 0;
  };
  return rows.filter((r) => r[measure] !== null).sort(order);
}

/** The best value of a measure among some rows, for a trophy. */
export function bestOf(rows: Scored[], measure: Measure) {
  return ranked(rows, measure).at(0)?.[measure] ?? null;
}

/** A measure as the page reads it. */
export function show(measure: Measure, value: number | null) {
  if (value === null) return "–";
  switch (measure) {
    case "quality":
      return value.toFixed(2);
    case "safety":
      return `${(value * 100).toFixed(1)}%`;
    case "speed":
      return `${value.toFixed(1)} s`;
    case "cost":
      return `CHF ${value.toFixed(2)}`;
  }
}

/** One colour per maker, as Foundry colours its bars by publisher. */
export function seriesOf(rows: Scored[]) {
  const labs = [...new Set(rows.map((r) => r.maker))].sort((a, b) =>
    a.localeCompare(b),
  );
  return (lab: string) =>
    `var(--series-${((labs.indexOf(lab) % 6) + 1).toString()})`;
}

/** The middle of some values, which splits off the most attractive quadrant. */
export function median(values: number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

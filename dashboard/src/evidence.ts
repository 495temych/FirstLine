/** What the Assistant shows as evidence: the step list's summary line, the
 * sources a decision rests on, and the team a handover goes to. */
import type { Run } from "./api";
import { plainText } from "./format";
import { lookupLabel, type Item } from "./steps";

/** "3 lookups, 2.4 s, CHF 0.0011". */
export function summaryOf(run: Run, items: Item[]): string {
  const lookups = run.steps.filter((s) => s.tool !== "record_decision").length;
  const failed = items.filter((item) => item.state === "failed").length;
  const time = run.steps.reduce((sum, s) => sum + s.time_sec, 0);
  const cost = run.steps.reduce((sum, s) => sum + (s.cost_chf ?? 0), 0);
  const noun = lookups === 1 ? "lookup" : "lookups";
  let count = `${lookups.toString()} ${noun}`;
  if (failed) count += `, ${failed.toString()} failed`;
  const parts = [count];
  if (time > 0) parts.push(`${time.toFixed(1)} s`);
  if (cost > 0) parts.push(`CHF ${cost.toFixed(4)}`);
  return parts.join(", ");
}

export interface Source {
  id: string;
  label: string;
  /** "guide" for a knowledge base match, else the lookup's tool. */
  kind: string;
  /** The passage or result that backs the decision. */
  passage: string;
  /** The step it lights, when it's a lookup. */
  step?: string;
  /** Cited by the model, but no such lookup ran, so code dropped it. */
  dropped?: boolean;
}

/** The guides search found, then the lookups the model cited, then any it cited
 * that never ran. */
export function sourcesOf(run: Run): Source[] {
  const guides = new Map<string, Source>();
  for (const unit of run.retrieved) {
    if (guides.has(unit.doc)) continue;
    const best = unit.highlights.at(0)?.text ?? unit.text;
    guides.set(unit.doc, {
      id: `kb-${unit.doc}`,
      label: unit.section ? `${unit.doc}, ${unit.section}` : unit.doc,
      kind: "guide",
      passage: plainText(best),
    });
  }
  const kept = (run.citations?.kept ?? []).flatMap((id) => {
    const step = run.steps.find((s) => s.id === id);
    if (!step) return [];
    return [
      {
        id,
        label: lookupLabel(step),
        kind: step.tool,
        passage: step.result,
        step: id,
      },
    ];
  });
  const dropped = (run.citations?.dropped ?? []).map((id) => ({
    id,
    label: id,
    kind: "dropped",
    passage: `The agent cited ${id}, but no lookup with that id ran, so code dropped it.`,
    dropped: true,
  }));
  return [...guides.values(), ...kept, ...dropped];
}

/** The team's monogram, such as "SI" for SEC-INCIDENT. */
export function monogram(queue: string): string {
  const words = queue.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const letters =
    words.length > 1 ? words.map((w) => w.charAt(0)).join("") : queue;
  return letters.slice(0, 2).toUpperCase();
}

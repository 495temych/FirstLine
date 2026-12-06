import { worth } from "./accuracy";
import type { Evaluation, ScoredTicket } from "./api";

export const CLOSES = new Set(["SELF_SERVE", "AUTO_FIX"]);

export const best = (t: ScoredTicket) => t.best_chf ?? worth(t);
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** The most a run could have been worth, every ticket right. */
export const ceiling = (run: Evaluation) =>
  run.summary.best_chf ?? sum(run.tickets.map(best));

/** Requests closed with no technician, rightly. */
export const closedRight = (run: Evaluation) =>
  run.tickets.filter((t) => t.action_correct && CLOSES.has(t.path)).length;

/** The share of the most it could earn that a run earned, or null when it
 * earned nothing to speak of. */
export function captured(run: Evaluation) {
  const most = ceiling(run);
  const net = sum(run.tickets.map(worth));
  return most > 0 ? net / most : null;
}

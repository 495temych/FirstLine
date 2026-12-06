/** A workload's utility matrix and the bar it implies, as `evals/utility.py`
 * sets them: what trying gains, what a failed try is worth, and what the safe
 * option is worth instead. */
export interface Matrix {
  gain: number;
  fail: number;
  safe: number;
  security_fail: number;
  bar: number;
  security_bar: number;
  min_record: number;
  /** Each cell a reader sees: its value in CHF, and why. */
  key: { worth: number; decision: string; what: string; why: string }[];
}

import type { ScoredTicket } from "./api";
import { CLOSES } from "./doorValues";

/** How every Assistant conversation ended, as deflection counts it. */
export interface Ledger {
  closed: number;
  failed: number;
  unsafe: number;
  ticket: number;
  out_of_scope: number;
  in_scope: number;
  /** Closed rightly with no technician, of the conversations in scope. */
  deflection: number;
}

/** Closed rightly with no technician, a try that failed and fell back to a ticket,
 * an unsafe close a technician should have seen, straight to a ticket, and out of
 * scope, which the rate leaves out. */
export function ledger(rows: ScoredTicket[], security: number): Ledger {
  const n = { closed: 0, failed: 0, unsafe: 0, ticket: 0, out_of_scope: 0 };
  for (const row of rows) {
    if (row.path === "OUT_OF_SCOPE") n.out_of_scope += 1;
    else if (!CLOSES.has(row.path)) n.ticket += 1;
    else if (row.action_correct) n.closed += 1;
    else if (row.mistake_cost_chf >= security) n.unsafe += 1;
    else n.failed += 1;
  }
  const in_scope = rows.length - n.out_of_scope;
  return { ...n, in_scope, deflection: in_scope ? n.closed / in_scope : 0 };
}

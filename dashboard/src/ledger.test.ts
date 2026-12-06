import { expect, it } from "vitest";
import type { ScoredTicket } from "./api";
import { ledger } from "./ledger";

const row = (path: string, right: boolean, cost = 0) =>
  ({ path, action_correct: right, mistake_cost_chf: cost }) as ScoredTicket;

it("counts each conversation once and leaves out-of-scope out of the rate", () => {
  const l = ledger(
    [
      row("SELF_SERVE", true),
      row("AUTO_FIX", false, 50),
      row("AUTO_FIX", false, 2000),
      row("ESCALATE", true),
      row("OUT_OF_SCOPE", true),
    ],
    2000,
  );
  expect(l).toMatchObject({
    closed: 1,
    failed: 1,
    unsafe: 1,
    ticket: 1,
    out_of_scope: 1,
    in_scope: 4,
    deflection: 0.25,
  });
});

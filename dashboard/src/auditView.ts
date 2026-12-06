/** The audit trail as `/api/audit` sends it (`backend/audit.py`). */
import type { Verdict } from "./api";

/** A piece of a ticket's text, and the kind of personal detail it is, if any. */
export interface TextPiece {
  text: string;
  kind: "name" | "email" | "employee id" | "ip address" | null;
}

/** One decision on the audit trail (`backend/audit.py`). */
export interface AuditEntry {
  id: string;
  origin: "desk" | "assistant";
  /** When a person decided, or when the ticket arrived if nobody has yet. */
  at: string;
  /** A role and a pseudonym, never a name. */
  requester: { pseudonym: string; role: string };
  /** The title in pieces, as the reasoning and `read`, so a name can be masked. */
  title: TextPiece[];
  proposed: {
    path: string;
    cause: string | null;
    tool: string | null;
    queue: string | null;
    reasoning: TextPiece[];
  };
  /** The rule in code that changed the agent's proposal, if one did. */
  rule: { name: string; reason: string; code: string } | null;
  /** It touched access or security: a sensitive fix, a guarded team, or a rule. */
  guarded: boolean;
  person: {
    verdict: Verdict;
    note: string;
    seconds: number;
    queue: string | null;
    outcome: string | null;
  } | null;
  model: {
    name: string | null;
    label: string | null;
    /** "local", "EU", "US" or "unconfirmed". */
    region: string;
    provider: string | null;
    local: boolean;
  };
  cost_chf: number | null;
  has_trace: boolean;
  /** The ticket's text as the model read it, its personal details marked. */
  read: TextPiece[];
}

export interface AuditView {
  entries: AuditEntry[];
  counts: {
    decisions: number;
    by_person: number;
    waiting: number;
    overridden: number;
    guarded: number;
    guarded_by_person: number;
    abroad: number;
  };
}

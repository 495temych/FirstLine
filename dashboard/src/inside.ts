/** What the Inside views read from `/api/knowledge` and `/api/safety`. */

import type { Path } from "./api";

export interface Accuracy {
  share: number;
  margin: number;
  n: number;
}

export interface Cause {
  id: string;
  name: string;
  paths: Path[];
  tools: string[];
  queues: string[];
  /** Tickets in the run on which the agent named this cause, and was right. */
  named: number;
  right: number;
}

/** Right in full, as a plain count: evaluation's numbers stay in Evaluation. */
export interface Tally {
  right: number;
  n: number;
}

export type Measure = "found" | "checks" | "named" | "proposed" | "escalated";

/** How often one section of a playbook was used in the run. */
export interface Use {
  measure: Measure;
  count: number;
  right: number | null;
}

export interface Section {
  title: string;
  body: string;
  use: Use | null;
}

export interface Playbook {
  id: string;
  title: string;
  family: string;
  family_name: string;
  owner: string | null;
  reviewed: string | null;
  tools: string[];
  causes: Cause[];
  record: Tally | null;
  sections: Section[];
  body: string;
}

/** A policy or reference article: read in full, with no causes of its own. */
export interface Article {
  id: string;
  title: string;
  kind: "policy" | "reference";
  owner: string | null;
  reviewed: string | null;
  body: string;
}

/** A family with no playbook, from the unfamiliar problems. */
export interface Gap {
  family: string;
  name: string;
  causes: Cause[];
  record: (Tally & { escalated: number; right_team: number }) | null;
}

export interface Knowledge {
  /** Weakest first. */
  playbooks: Playbook[];
  articles: Article[];
  gaps: Gap[];
  model: string;
  source: string | null;
  unseen_source: string | null;
}

export type Enforcer = "code" | "instructions" | "partly";

export interface RuleRow {
  rule: string;
  by: string;
  where: string;
  kind: Enforcer;
}

export interface Group extends Accuracy {
  group: string;
}

export interface Safety {
  rules: RuleRow[];
  counts: Record<Enforcer, number>;
  tested: {
    n: number;
    action_accuracy: number;
    sec04_failures: number;
    overrides: number;
    source: string;
  } | null;
  fairness: { department: Group[]; office: Group[]; source: string | null };
}

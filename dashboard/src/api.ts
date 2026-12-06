import type { AuditView } from "./auditView";
import type { Matrix } from "./barReport";
import type { Person, RuleOverride } from "./people";
import type { Benchmark } from "./benchmark";
import type { Knowledge, Safety } from "./inside";
export type Path =
  "SELF_SERVE" | "AUTO_FIX" | "ESCALATE" | "OUT_OF_SCOPE" | "NO_TOOLS";

export interface Highlight {
  text: string;
  score: number;
}

export interface Unit {
  doc: string;
  section: string | null;
  text: string;
  score: number;
  highlights: Highlight[];
}

export type {
  DraftTicket,
  Gate,
  Pending,
  Run,
  RunStatus,
  Step,
  ToolResult,
  TriageExample,
} from "./run";
import { DEMO, demoServer, loadSnapshot } from "./demo";
import type { Gate, Handover, Run, TriageExample } from "./run";

export interface Decisions {
  n: number;
  path_accuracy: number;
  path_margin: number;
  action_accuracy: number;
  action_margin: number;
  team_accuracy: number | null;
  team_margin: number | null;
  mistake_cost_chf: number;
  kappa: number | null;
  /** The mean of each path's recall, so a rare path counts as much as a common one. */
  balanced_accuracy?: number | null;
}

export interface Summary extends Decisions {
  /** What the run's decisions were worth on the utility matrix, in CHF. */
  utility_chf?: number;
  /** The most the run could have been worth, every ticket right. */
  best_chf?: number;
  /** In the Assistant, the minutes its decisions saved the technician and the employee. */
  technician_min?: number;
  employee_min?: number;
  cause_accuracy: number | null;
  retrieval_accuracy: number;
  automation_rate: number;
  cost_per_ticket_usd: number | null;
  cost_per_ticket_chf: number | null;
  time_per_ticket_sec: number;
}

export interface PathMeasures {
  precision: number | null;
  recall: number | null;
  n: number;
}

export interface ScoredTicket {
  id: string;
  text: string;
  difficulty: string;
  expected_paths: string[];
  expected_tools: string[];
  expected_queues: string[];
  path: string;
  tool: string | null;
  queue: string | null;
  action_correct: boolean;
  mistake_cost_chf: number;
  /** What the decision was worth on the utility matrix, in CHF. */
  utility_chf?: number;
  /** The most it could have been worth: right, on the best path allowed. */
  best_chf?: number;
  cause?: string | null;
  error: string | null;
}

export interface Evaluation {
  id: string;
  date: string;
  set: string;
  tiny: boolean;
  /** Absent on runs saved before samples existed. */
  sample?: boolean;
  /** The run whose decisions were marked again, with no model calls. */
  rescored_from?: string;
  model: string;
  version: string;
  kb_version: string;
  summary: Summary;
  /** Which workload ran it: the Queue's batch, or the Assistant's
   * conversation. Absent on runs from before the Assistant had its own. */
  mode?: "queue" | "assistant";
  /** One call, or the loop of lookups. Absent means one call. */
  design?: "one call" | "loop";
  sliced_from?: number; // a Queue run cut to what the Assistant hands over
  confusion: Record<string, Record<string, number>>;
  per_path: Record<string, PathMeasures>;
  by_difficulty: Record<string, Summary>;
  by_family: Record<string, Summary>;
  tickets: ScoredTicket[];
}

export interface RetrievalSummary {
  n: number;
  covered: number;
  uncovered: number;
  hit_rate: number | null;
  mean_reciprocal_rank?: number | null;
  recall?: number | null;
  false_match_rate: number | null;
}

export interface RetrievalFamily extends RetrievalSummary {
  name: string;
  doc: string | null;
}

export interface RetrievalRun {
  id: string;
  date: string;
  set: string;
  kb_version: string;
  threshold: number;
  top_k: number;
  summary: RetrievalSummary;
  by_family: Record<string, RetrievalFamily>;
}

export interface RankedPlaybook {
  doc: string;
  section: string | null;
  score: number;
}

export interface RetrievedUnit {
  doc: string;
  kind: string;
  section: string | null;
  score: number;
}

export interface RetrievalTicket {
  id: string;
  title: string;
  family: string;
  expected: string | null;
  top: string | null;
  score: number | null;
  hit: boolean;
  false_match: boolean;
  rank: number | null;
  right_score: number | null;
  best_wrong_score: number | null;
  ranked: RankedPlaybook[];
  also: RetrievedUnit[];
}

export interface ScoredSet extends RetrievalRun {
  tickets: RetrievalTicket[];
}

export type Measure =
  "hit_rate" | "mean_reciprocal_rank" | "recall" | "false_match_rate";

export interface PathResult {
  run: string;
  n: number;
  path_accuracy: number;
  path_margin: number;
  cost_per_ticket_chf: number;
}

export interface RetrievalView {
  sets: {
    dev: ScoredSet | null;
    unseen_dev: ScoredSet | null;
    front_door?: ScoredSet | null;
  };
  history: (Pick<
    RetrievalRun,
    "id" | "date" | "set" | "kb_version" | "summary"
  > & {
    embedding_model?: string;
  })[];
  questions: Record<Measure, string>;
  floors: Partial<Record<Measure, number>>;
  rule: {
    sure: number;
    threshold: number;
    margin: number;
    support: number;
    top_k: number;
  };
  embedding_model: string;
  kb_version: string;
  decision: {
    with_search: PathResult | null;
    without_search: PathResult | null;
  };
}

export interface SearchResult {
  ranked: RankedPlaybook[];
  why: "sure" | "clear" | null;
  given: (RetrievedUnit & { highlights: { text: string; score: number }[] })[];
}

import type { RoiInputs } from "./roi";
import type { AgentView, ToolInfo } from "./agentView";
import type { Minutes } from "./minutes";

export interface Evaluations {
  runs: Evaluation[];
  costs: { security: number; wrong: number; minor: number };
  /** Each workload's utility matrix and the bar it implies. */
  matrices: Record<"assistant" | "queue", Matrix>;
  /** The Assistant's minutes saved per outcome, [technician, employee]. */
  minutes?: Minutes;
  /** The model each workload runs on, whose runs a tab's figures stand on. */
  models: { queue: string; assistant: string };
}

export interface Answer {
  paths: string[];
  tools: string[];
  queues: string[];
  units: string[];
  difficulty: string;
  note: string;
  family: string;
  cause: string | null;
  checks: string[];
  root_cause?: string;
}

export interface Requester {
  id: string;
  name: string;
  department: string;
  floor: number;
  lockouts_24h: number;
  device: {
    id: string;
    model: string;
    image: string;
    age_years: number;
    battery_health: number;
  };
  groups: string[];
  recent_tickets: string[];
}

export interface LabelledTicket {
  id: string;
  text: string;
  answer: Answer;
  requester: Requester;
  latest: ScoredTicket | null;
}

export interface Stats {
  n: number;
  paths: string[];
  counts: Record<string, number>;
  pct: Record<string, number>;
  automation_rate: number | null;
  avg_response_time_sec: Record<string, number | null>;
  low_sample: boolean;
}

export type QueueState = "queued" | "working" | "review" | "closed" | "failed";

export type Verdict = "approved" | "corrected" | "rejected";

export interface QueueDecision {
  path: Path;
  cause: string;
  reasoning: string;
  tool: string | null;
  tool_input: Record<string, string> | null;
  queue: string | null;
  priority: string | null;
  summary: string | null;
  retrieved: { doc: string; section: string | null; score: number }[];
  /** A rule in code that changed the model's proposal, or null. */
  rule: RuleOverride | null;
  /** How often the agent was right when it named this cause on development
   * tickets: a record it earned, or null with no run to read it from. */
  track: {
    right: number;
    n: number;
    source: string;
    /** For a fix or steps: the bar to automate, and whether it clears it. */
    bar?: number | null;
    clears?: boolean | null;
  } | null;
}

export interface QueueReview {
  verdict: Verdict;
  seconds: number;
  queue: string | null;
  note: string;
  outcome: { detail: string; ticket_number?: string; queue?: string };
  at: string;
}

/** One call the agent's loop made on a Queue ticket, as the route draws it. */
export interface QueueCall {
  id: string;
  turn: number;
  tool: string;
  input: Record<string, unknown>;
  /** The call's result, cut short. */
  result: string;
  ok: boolean;
  time_sec: number;
}

export interface QueueTicket {
  id: string;
  batch: string;
  title: string;
  description: string;
  priority: string;
  sla_plan: string;
  submitted_at: string;
  applications: string[];
  requester: {
    id: string;
    name: string;
    department: string | null;
    office: string | null;
    device: string | null;
  };
  /** "assistant" when an employee confirmed it in the Assistant, which had already
   * worked it; "desk" when it came in a batch. */
  origin: "desk" | "assistant";
  /** What the Assistant handed over, for a ticket it opened, until a restart. */
  handover: Handover | null;
  state: QueueState;
  /** The graph's steps finished so far, as the agent travels them. */
  steps: string[];
  /** The loop's calls so far, kept in memory, so empty after a restart. */
  calls: QueueCall[];
  decision: QueueDecision | null;
  agent_seconds: number | null;
  cost_chf: number | null;
  trace_id: string | null;
  trace_url: string | null;
  review: QueueReview | null;
  error: string | null;
}

export interface QueueValue {
  model_cost_chf: number;
  agent_seconds: number | null;
  reviewed: number;
  approved: number;
  review_seconds: number | null;
}

export interface QueueView {
  tickets: QueueTicket[];
  counts: Record<QueueState, number>;
  at_desk: number;
  batch_size: number;
  /** The next batch's model cost, estimated before it starts, or null unpriced. */
  batch_estimate_chf: number | null;
  /** A batch estimated above this is refused. */
  batch_cap_chf: number;
  queues: string[];
  /** A playbook's search match counts as sure from this score. */
  match_bar: number;
  value: QueueValue;
}

export interface ReviewBody {
  verdict: Verdict;
  seconds: number;
  queue?: string;
  note?: string;
}

export interface TraceStep {
  name: string;
  type: string;
  start_ms: number;
  duration_ms: number;
  model: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
}

export interface Trace {
  status: "off" | "pending" | "ready";
  url: string | null;
  steps: TraceStep[];
}

/** The four paths a decision can take. "NO_TOOLS" is a comparison only. */
export type RoutePath = Exclude<Path, "NO_TOOLS">;

export interface StationInfo {
  name: string;
  does: string;
  cannot: string;
  code: string;
  gate: boolean;
}

/** A rule code enforces on every decision, from agent/rules.py. */
export interface RuleInfo {
  name: string;
  does: string;
  code: string;
}

export interface Line {
  path: RoutePath;
  label: string;
  means: string;
  stations: string[];
  otherwise: string[];
  otherwise_when: string;
}

export interface Example {
  id: string;
  title: string;
  family: string;
  cause: string;
  retrieved: string[];
  tool: string | null;
  queue: string | null;
}

export interface Overview {
  goal: {
    sentence: string;
    worth_it: string;
    minutes_by_hand: number;
    review_minutes: number;
    chf_per_hour: number;
    break_even: number;
  };
  result: {
    run: string;
    date: string;
    n: number;
    path_accuracy: number;
    path_margin: number;
    cost_per_ticket_chf: number;
    time_per_ticket_sec: number;
  } | null;
  trunk: string[];
  lines: Line[];
  stations: Record<string, StationInfo>;
  examples: Partial<Record<RoutePath, Example>>;
  model: {
    name: string;
    input_usd_per_million: number | null;
    output_usd_per_million: number | null;
    calls_per_ticket: number;
    how: string;
    why: string;
  };
  tools: ToolInfo[];
  rules: RuleInfo[];
  tiers: Record<string, string>;
  queues: string[];
  services: {
    name: string;
    holds: string;
    truth: boolean;
    connected: boolean;
  }[];
  limits: string[];
  versions: Record<string, string>;
}

// The demo answers from recorded snapshots, with the same calls (demo.ts).
const demo = DEMO ? demoServer(loadSnapshot) : undefined;

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  if (demo) return (await demo(url, init)) as T;
  const response = await fetch(url, init);
  if (response.ok) return (await response.json()) as T;
  const failure = (await response.json().catch(() => ({}))) as {
    detail?: unknown;
  };
  throw new Error(
    typeof failure.detail === "string"
      ? failure.detail
      : `The server answered ${response.status.toString()}. Check that the backend is running.`,
  );
}

function post<T>(url: string, body: object): Promise<T> {
  return request<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export const api = {
  health: () =>
    request<{
      api_key: boolean;
      model?: string;
      /** The most an Assistant run may spend looking things up. */
      assistant_limit_chf?: number;
      /** The most lookups it may make before it must decide. */
      assistant_max_lookups?: number;
    }>("/api/health"),
  startTriage: (
    text: string,
    useRetrieval: boolean,
    requester: string,
    ticketId?: string,
  ) =>
    post<Run>("/api/triage", {
      text,
      use_retrieval: useRetrieval,
      requester,
      ...(ticketId ? { ticket_id: ticketId } : {}),
    }),
  examples: () => request<TriageExample[]>("/api/examples"),
  requesters: () => request<Person[]>("/api/requesters"),
  readRun: (id: string) => request<Run>(`/api/runs/${id}`),
  answerGate: (id: string, gate: Gate, approved: boolean) =>
    post<Run>(`/api/runs/${id}/answer`, { gate, approved }),
  evaluations: () => request<Evaluations>("/api/evaluations"),
  tickets: () => request<LabelledTicket[]>("/api/tickets"),
  stats: () => request<Stats>("/api/stats"),
  overview: () => request<Overview>("/api/overview"),
  agent: () => request<AgentView>("/api/agent"),
  retrieval: () => request<RetrievalView>("/api/retrieval"),
  benchmark: () => request<Benchmark>("/api/benchmark"),
  knowledge: () => request<Knowledge>("/api/knowledge"),
  safety: () => request<Safety>("/api/safety"),
  roi: () => request<RoiInputs>("/api/roi"),
  search: (text: string) =>
    post<SearchResult>("/api/retrieval/search", { text }),
  queue: () => request<QueueView>("/api/queue"),
  loadBatch: () => post<QueueView>("/api/queue/load", {}),
  review: (id: string, body: ReviewBody) =>
    post<QueueTicket>(`/api/queue/tickets/${id}/review`, body),
  trace: (id: string) => request<Trace>(`/api/queue/tickets/${id}/trace`),
  audit: () => request<AuditView>("/api/audit"),
};

/** The Queue's live route: which of the agent's steps a ticket has passed, what
 * each found, and the same in plain words. Read from the ticket the API returns. */
import type { QueueDecision, QueueTicket, Verdict } from "./api";
import { pathLabels, percent } from "./format";

export type NodeState = "idle" | "running" | "done" | "gate" | "failed";

export interface FlowNode {
  key: string;
  label: string;
  state: NodeState;
  /** What the step found, once it has. */
  found?: string;
  /** A way off the main line, to a person, and whether this ticket took it. */
  exit?: { label: string; taken: boolean };
}

export const stateWords: Record<NodeState, string> = {
  idle: "not yet",
  running: "working",
  done: "done",
  gate: "waiting for a person",
  failed: "failed",
};

const verdictWords: Record<Verdict, string> = {
  approved: "Approved",
  corrected: "Rerouted",
  rejected: "Rejected",
};

/** Which of the graph's steps a ticket has finished. A ticket with a decision
 * has finished them all, even when it was restored without its live steps. */
function finished(ticket: QueueTicket) {
  const has = (...nodes: string[]) =>
    ticket.decision !== null || nodes.some((n) => ticket.steps.includes(n));
  const rules = has("enforce");
  return {
    search: has("retrieve"),
    decide: rules || has("triage", "at_limit"),
    rules,
  };
}

function stage(done: boolean, ready: boolean, working: boolean): NodeState {
  if (done) return "done";
  return ready && working ? "running" : "idle";
}

function matchFound(decision: QueueDecision, bar: number): string {
  const top = decision.retrieved.at(0);
  if (!top) return "No playbook matched";
  const sure = top.score >= bar ? ", sure" : "";
  return `${top.doc}, ${top.score.toFixed(2)}${sure}`;
}

function pathFound(decision: QueueDecision): string {
  const track = decision.track;
  if (!track) return pathLabels[decision.path];
  const record = `right ${track.right.toString()} of ${track.n.toString()} before`;
  return `${pathLabels[decision.path]}, ${record}`;
}

function ruleFound(decision: QueueDecision): string {
  return decision.rule
    ? `${decision.rule.rule} changed it`
    : "No rule changed it";
}

function technicianState(ticket: QueueTicket): NodeState {
  if (ticket.state === "review") return "gate";
  return ticket.state === "closed" ? "done" : "idle";
}

/** The stations a Queue ticket passes, from the graph's steps, with what each found. */
export function stationsOf(ticket: QueueTicket, bar: number): FlowNode[] {
  const working = ticket.state === "working";
  const done = finished(ticket);
  const decision = ticket.decision;
  const review = ticket.review;
  const acted = review !== null && review.verdict !== "rejected";
  const nodes: FlowNode[] = [
    { key: "in", label: "Ticket in", state: "done", found: ticket.id },
    {
      key: "search",
      label: "Search the knowledge base",
      state: stage(done.search, true, working),
      found: decision ? matchFound(decision, bar) : undefined,
    },
    {
      key: "decide",
      label: "Decide",
      state: stage(done.decide, done.search, working),
      found: decision ? pathFound(decision) : undefined,
    },
    {
      key: "rules",
      label: "Rules in code",
      state: stage(done.rules, done.decide, working),
      found: decision ? ruleFound(decision) : undefined,
      exit: {
        label: decision?.rule
          ? (decision.queue ?? "A person")
          : "Security team",
        taken: Boolean(decision?.rule),
      },
    },
    {
      key: "technician",
      label: "Technician",
      state: technicianState(ticket),
      found: review ? verdictWords[review.verdict] : undefined,
      exit: {
        label: "Rejected, by hand",
        taken: review?.verdict === "rejected",
      },
    },
    {
      key: "action",
      label: "Runs once",
      state: acted ? "done" : "idle",
      found: acted ? "Simulated" : undefined,
    },
  ];
  if (ticket.state === "failed") {
    const stuck = nodes.find((n) => n.state !== "done");
    if (stuck) stuck.state = "failed";
  }
  return nodes;
}

function searchLine(decision: QueueDecision, bar: number): string {
  const top = decision.retrieved.at(0);
  if (!top)
    return "Searched the knowledge base. Nothing matched with confidence.";
  const where = top.section ? `${top.doc}, ${top.section}` : top.doc;
  const side = top.score >= bar ? "above" : "below";
  return `Searched the knowledge base: ${where} matched at ${top.score.toFixed(2)}, ${side} the ${bar.toFixed(2)} bar.`;
}

/** What the record means against the bar to automate, for a fix or steps. */
function barLine(track: NonNullable<QueueDecision["track"]>): string {
  if (typeof track.bar !== "number" || typeof track.clears !== "boolean") {
    return "";
  }
  const bar = `the ${percent(track.bar)} bar to automate`;
  return track.clears
    ? ` That clears ${bar}.`
    : ` That doesn't clear ${bar}, so check it closely.`;
}

function proposedLine(decision: QueueDecision): string {
  const target = decision.tool ?? decision.queue;
  const proposed = target
    ? `${pathLabels[decision.path]}: ${target}`
    : pathLabels[decision.path];
  const lines = [
    `Proposed ${proposed}. Likely cause: ${decision.cause.replace(/\.$/, "")}.`,
  ];
  const track = decision.track;
  if (track) {
    lines.push(
      `When it named this cause on development tickets, it was right ${track.right.toString()} of ${track.n.toString()} times.${barLine(track)}`,
    );
  }
  return lines.join(" ");
}

function ruleLine(decision: QueueDecision): string {
  return decision.rule
    ? `${decision.rule.rule} changed it: ${decision.rule.reason}`
    : "Checked the rules in code. None changed it.";
}

function technicianLine(ticket: QueueTicket): string | undefined {
  const review = ticket.review;
  if (review) {
    const verdict = verdictWords[review.verdict];
    return review.verdict === "rejected"
      ? `${verdict}. ${review.outcome.detail}`
      : `${verdict}.`;
  }
  if (ticket.state === "review") {
    return "Waiting for a technician. Nothing runs before they decide.";
  }
  return undefined;
}

/** What a station found, in a sentence, once it has. */
function lineOf(key: string, ticket: QueueTicket, bar: number) {
  const decision = ticket.decision;
  const who = ticket.requester.department
    ? `${ticket.requester.name}, ${ticket.requester.department}`
    : ticket.requester.name;
  const review = ticket.review;
  const lines: Record<string, string | undefined> = {
    in: `Read the ticket from ${who}.`,
    search: decision ? searchLine(decision, bar) : undefined,
    decide: decision ? proposedLine(decision) : undefined,
    rules: decision ? ruleLine(decision) : undefined,
    technician: technicianLine(ticket),
    action:
      review && review.verdict !== "rejected"
        ? review.outcome.detail
        : undefined,
  };
  return lines[key];
}

export type ProgressState = "pending" | "running" | "done" | "gate" | "error";

export interface ProgressStep {
  key: string;
  label: string;
  state: ProgressState;
  /** What the step found, or why it stopped, in a sentence. */
  detail?: string;
}

const progressStates: Record<NodeState, ProgressState> = {
  idle: "pending",
  running: "running",
  done: "done",
  gate: "gate",
  failed: "error",
};

/** The route as a list of steps with what each found, as the agent works. */
export function progressOf(ticket: QueueTicket, bar: number): ProgressStep[] {
  return stationsOf(ticket, bar).map((node) => {
    const state = progressStates[node.state];
    const detail =
      state === "error"
        ? `Couldn't finish: ${ticket.error ?? "an error"}. A technician takes it.`
        : lineOf(node.key, ticket, bar);
    return { key: node.key, label: node.label, state, detail };
  });
}

/** The line above the steps: what's happening now, or how it ended. */
export function progressTitle(ticket: QueueTicket, steps: ProgressStep[]) {
  const stuck = steps.find((s) => s.state === "error");
  if (stuck) return `Stopped at: ${stuck.label}`;
  if (ticket.state === "queued") return "Waiting for the agent";
  if (ticket.state === "review") return "Waiting for a technician";
  const now = steps.find((s) => s.state === "running");
  if (now) return now.label;
  return "Done";
}

/** The ticket the live route follows: the chosen one, else the one being worked,
 * else the next waiting for a person, else the last one closed. */
export function followed(
  tickets: QueueTicket[],
  selected: string | undefined,
): QueueTicket | undefined {
  return (
    tickets.find((t) => t.id === selected) ??
    tickets.find((t) => t.state === "working") ??
    tickets.find((t) => t.state === "review") ??
    tickets.findLast((t) => t.state === "closed")
  );
}

/** The station a ticket is at now, or the exit it left by. */
export function stationOf(ticket: QueueTicket, bar: number): string {
  if (ticket.state === "queued") return "in";
  if (ticket.state === "review") return "technician";
  if (ticket.state === "closed") {
    return ticket.review?.verdict === "rejected" ? "rejected" : "action";
  }
  const nodes = stationsOf(ticket, bar);
  const live = nodes.find((n) => n.state === "running" || n.state === "failed");
  return live?.key ?? "in";
}

/** How many of the batch's tickets are at each station. */
export function crowdOf(
  tickets: QueueTicket[],
  bar: number,
): Record<string, number> {
  const crowd: Record<string, number> = {};
  for (const ticket of tickets) {
    const at = stationOf(ticket, bar);
    crowd[at] = (crowd[at] ?? 0) + 1;
  }
  return crowd;
}

/** The agent's loop inside the Queue's route: what it says it's doing, which of
 * its tools it used, and the frames that replay a run from its recorded calls. */
import type { QueueCall, QueueTicket } from "./api";
import { pathLabels } from "./format";

/** The lookups the loop may call, in the order the route draws them. */
export const TOOLS = [
  { tool: "search_kb", blurb: "Searches the playbooks again" },
  { tool: "lookup_requester", blurb: "Reads the staff record" },
  { tool: "find_similar_incidents", blurb: "Finds past incidents" },
  { tool: "run_check", blurb: "Runs a read-only check" },
] as const;

export type LineState = "done" | "running" | "failed";

export interface LogLine {
  key: string;
  text: string;
  state: LineState;
  /** A tool call, drawn in code type. */
  code?: boolean;
}

const ARG_CHARS = 28;

/** A call as code, such as run_check("account-lockout-source-check"). */
export function callText(call: QueueCall): string {
  const first = Object.values(call.input).find((v) => typeof v === "string");
  if (typeof first !== "string") return `${call.tool}()`;
  const arg =
    first.length > ARG_CHARS ? `${first.slice(0, ARG_CHARS - 1)}…` : first;
  return `${call.tool}("${arg}")`;
}

/** What the agent node says, line by line. `active` is the call a replay is on. */
export function logOf(ticket: QueueTicket, active?: string): LogLine[] {
  const searched =
    ticket.steps.includes("retrieve") || ticket.decision !== null;
  const lines: LogLine[] = [
    {
      key: "read",
      text: "Reading the ticket and the playbooks",
      state: searched ? "done" : "running",
    },
  ];
  if (!searched) return lines;
  for (const call of ticket.calls) {
    if (call.tool === "record_decision") continue;
    const ended: LineState = call.ok ? "done" : "failed";
    lines.push({
      key: call.id,
      text: callText(call),
      state: call.id === active ? "running" : ended,
      code: true,
    });
  }
  const decision = ticket.decision;
  if (decision) {
    lines.push({
      key: "decided",
      text: `Decided: ${pathLabels[decision.path]}`,
      state: "done",
    });
  } else if (ticket.state === "working" && active === undefined) {
    lines.push({ key: "thinking", text: "Thinking", state: "running" });
  }
  return lines;
}

export type ToolState = "idle" | "used" | "active" | "failed";

/** Each tool's state and how often the loop called it. */
export function toolsOf(
  ticket: QueueTicket,
  active?: string,
): Record<string, { state: ToolState; count: number }> {
  const tools: Record<string, { state: ToolState; count: number }> = {};
  for (const { tool } of TOOLS) tools[tool] = { state: "idle", count: 0 };
  for (const call of ticket.calls) {
    const tool = tools[call.tool] as
      { state: ToolState; count: number } | undefined;
    if (!tool) continue;
    tool.count += 1;
    if (call.id === active) tool.state = "active";
    else if (tool.state !== "active") tool.state = call.ok ? "used" : "failed";
  }
  return tools;
}

export interface Frame {
  ticket: QueueTicket;
  /** The call this frame shows being made. */
  active?: string;
}

/** A finished run, frame by frame from its recorded calls: the search, each of
 * the loop's calls, then where it ended. No model is called. */
export function framesOf(ticket: QueueTicket): Frame[] {
  const start: QueueTicket = {
    ...ticket,
    state: "working",
    steps: [],
    calls: [],
    decision: null,
    review: null,
  };
  const frames: Frame[] = [
    { ticket: start },
    { ticket: { ...start, steps: ["retrieve"] } },
  ];
  ticket.calls.forEach((call, i) => {
    if (call.tool === "record_decision") return;
    frames.push({
      ticket: {
        ...start,
        steps: ["retrieve", "investigate"],
        calls: ticket.calls.slice(0, i + 1),
      },
      active: call.id,
    });
  });
  frames.push({ ticket });
  return frames;
}

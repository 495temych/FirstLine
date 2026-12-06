import type { Evaluation, ScoredTicket } from "./api";
import { evaluations } from "./test-data";

const [tiny] = evaluations.runs;

/** One front-door request, right and worth the most it could be unless told. */
export function request(given: Partial<ScoredTicket> & { id: string }) {
  return {
    text: `Request ${given.id}`,
    difficulty: "routine",
    expected_paths: ["SELF_SERVE"],
    expected_tools: [],
    expected_queues: [],
    path: "SELF_SERVE",
    tool: null,
    queue: null,
    action_correct: true,
    mistake_cost_chf: 0,
    utility_chf: 60,
    best_chf: 60,
    error: null,
    ...given,
  } satisfies ScoredTicket;
}

const tickets = [
  request({ id: "FD-001" }),
  request({ id: "FD-002" }),
  // Could close, handed over.
  request({
    id: "FD-003",
    text: "How do I get Blender?",
    path: "ESCALATE",
    queue: "DESK-SUPPORT",
    action_correct: false,
    mistake_cost_chf: 120,
    utility_chf: 20,
  }),
  request({
    id: "FD-004",
    expected_paths: ["OUT_OF_SCOPE"],
    path: "OUT_OF_SCOPE",
    utility_chf: 5,
    best_chf: 5,
  }),
];

/** An Assistant run on the front door: 4 requests, CHF 145 of a most of 185. */
export const door: Evaluation = {
  ...tiny,
  id: "20261119-front_door-assistant-loop",
  date: "2026-11-19T10:00:00+00:00",
  set: "front_door",
  tiny: false,
  mode: "assistant",
  design: "loop",
  model: "google/gemini-3.1-flash-lite",
  summary: {
    ...tiny.summary,
    n: 4,
    action_accuracy: 0.75,
    action_margin: 0.4,
    utility_chf: 145,
    best_chf: 185,
    technician_min: 85,
    employee_min: 48,
  },
  tickets,
};

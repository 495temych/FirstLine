import type { AgentView, SearchScore } from "./agentView";

const score = (hit: number, covered: number, uncovered = 0): SearchScore => ({
  n: covered + uncovered,
  covered,
  uncovered,
  hit_rate: covered ? hit / covered : null,
  false_match_rate: uncovered ? 0 : null,
});

export const agent: AgentView = {
  modes: {
    assistant: {
      who: "An employee, in chat, waiting for the answer",
      design: "loop",
      model: "google/gemini-3.1-flash-lite",
      lookups: 6,
      limit: "CHF 0.01 of lookups a request",
      approves: "The employee approves a routine fix for their own account",
      sensitive: "Becomes a ticket for the Queue",
      ends: "Solved in chat, or handed over with the ticket filled in",
      measured: {
        run: "20261119T134416-front_door-assistant-loop",
        set: "front_door",
        n: 40,
        action_accuracy: 0.9,
        time_p50_sec: 4.2,
        cost_per_ticket_chf: 0.0011,
      },
    },
    queue: {
      who: "Tickets the Assistant handed over, worked overnight",
      design: "single",
      model: "local/qwen",
      lookups: 0,
      limit: "CHF 0.20 a batch",
      approves: "A technician approves or corrects every proposal",
      sensitive: "Proposed to a technician, who decides",
      ends: "A proposal a technician approved, rerouted or rejected",
      measured: {
        run: "20261111T164745-dev",
        set: "dev",
        n: 129,
        action_accuracy: 0.8,
        time_p50_sec: 9,
        cost_per_ticket_chf: 0,
      },
    },
  },
  search: {
    embedding_model: "text-embedding-3-small",
    hosted: true,
    bar: { sure: 0.58, threshold: 0.35, margin: 0.06, support: 0.35 },
    top_k: 3,
    sections: 120,
    scores: {
      front_door: {
        summary: score(28, 34),
        embedding_model: "text-embedding-3-small",
      },
      dev: {
        summary: score(128, 129),
        embedding_model: "text-embedding-3-small",
      },
      unseen_dev: {
        summary: score(0, 0, 52),
        embedding_model: "text-embedding-3-small",
      },
    },
    chat_by_model: {
      "text-embedding-3-small": score(28, 34),
      "all-MiniLM-L6-v2": score(21, 34),
    },
    techniques: [
      {
        name: "Search by meaning",
        technical: "dense embeddings",
        status: "in use",
        does: "The closest win.",
      },
      {
        name: "Keywords beside meaning",
        technical: "hybrid search, BM25",
        status: "measured, not adopted",
        does: "Unfamiliar problems matched wrongly.",
      },
    ],
  },
  call: {
    tool: "record_decision",
    form: [
      { name: "rationale", does: "The likely cause.", required: true },
      { name: "path", does: "One of four paths.", required: true },
    ],
    max_lookups: 6,
  },
  lookups: [
    { name: "search_kb", does: "Search the guides again.", takes: ["query"] },
    { name: "lookup_requester", does: "The requester's record.", takes: [] },
  ],
  tools: [
    {
      name: "reset_mfa",
      does: "Resets MFA. Logged.",
      tier: "routine",
      owner: null,
      escalation: false,
      assistant: "The employee approves",
      queue: "A technician approves",
    },
    {
      name: "grant_access",
      does: "Grants access.",
      tier: "sensitive",
      owner: "Security",
      escalation: false,
      assistant: "Not run: becomes a ticket",
      queue: "A technician approves",
    },
    {
      name: "create_escalation_ticket",
      does: "Hands over.",
      tier: "routine",
      owner: null,
      escalation: true,
      assistant: "Fills in the ticket; the employee confirms it",
      queue: "Routes the ticket; a technician approves",
    },
  ],
  rules: [{ name: "Lockouts", does: "Three lockouts escalate.", code: "R1" }],
  stack: [{ name: "LangGraph", role: "The route", where: "agent/graph.py" }],
  limits: ["The guides are synthetic."],
};

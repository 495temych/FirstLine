/** What the agent page reads from `/api/agent`: its internals, from the code. */
export interface ToolInfo {
  name: string;
  does: string;
  tier: "routine" | "sensitive";
  owner: string | null;
  escalation: boolean;
}

export interface AgentMode {
  who: string;
  design: string;
  model: string;
  lookups: number;
  limit: string;
  approves: string;
  sensitive: string;
  ends: string;
  measured: {
    run: string;
    set: string;
    n: number;
    action_accuracy: number;
    time_p50_sec: number;
    cost_per_ticket_chf: number | null;
  } | null;
}

export interface SearchScore {
  n: number;
  covered: number;
  uncovered: number;
  hit_rate: number | null;
  false_match_rate: number | null;
}

export interface AgentView {
  modes: Record<"assistant" | "queue", AgentMode>;
  search: {
    embedding_model: string;
    hosted: boolean;
    bar: { sure: number; threshold: number; margin: number; support: number };
    top_k: number;
    sections: number;
    scores: Partial<
      Record<
        "front_door" | "dev" | "unseen_dev",
        { summary: SearchScore; embedding_model: string }
      >
    >;
    chat_by_model: Record<string, SearchScore>;
    techniques: {
      name: string;
      technical: string;
      status: "in use" | "measured, not adopted" | "proposed";
      does: string;
    }[];
  };
  call: {
    tool: string;
    form: { name: string; does: string; required: boolean }[];
    max_lookups: number;
  };
  lookups: { name: string; does: string; takes: string[] }[];
  tools: (ToolInfo & { assistant: string; queue: string })[];
  rules: { name: string; does: string; code: string }[];
  stack: { name: string; role: string; where: string }[];
  limits: string[];
}

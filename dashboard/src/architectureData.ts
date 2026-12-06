/** FirstLine's architecture as the diagram on The agent page draws it, in its
 * two builds: the prototype, the dashboard with its live API, and the demo,
 * the same dashboard replaying snapshots of that API. Each piece names the
 * code it lives in, so the drawing can be checked against what runs. */

/** How long the diagram stays on each hop of a request it follows. */
export const HOP_MS = 2200;

export type Build = "prototype" | "demo";
export type PieceIcon =
  | "browser"
  | "api"
  | "graph"
  | "rules"
  | "tools"
  | "search"
  | "store"
  | "trace"
  | "model"
  | "files";

export interface Zone {
  id: string;
  label: string;
  /** Where it runs, such as "EU". */
  where: string;
}

export interface Piece {
  id: string;
  zone: string;
  name: string;
  /** What it does, in a line. */
  role: string;
  /** The code it lives in. */
  code: string;
  icon: PieceIcon;
}

export interface Link {
  id: string;
  from: string;
  to: string;
  label?: string;
}

/** One step of a request through the pieces. */
export interface Hop {
  text: string;
  pieces: string[];
  links: string[];
}

export interface Architecture {
  zones: Zone[];
  pieces: Piece[];
  links: Link[];
  hops: Hop[];
  /** What this build is for, in a sentence. */
  summary: string;
}

const DASHBOARD: Piece = {
  id: "dashboard",
  zone: "browser",
  name: "Dashboard",
  role: "React and Vite. The same build in both: only its API client differs",
  code: "dashboard/src/api.ts",
  icon: "browser",
};

const PROTOTYPE: Architecture = {
  summary:
    "The working product: every request goes through the live API, the agent and a real model, and is traced.",
  zones: [
    { id: "browser", label: "Browser", where: "Visitor" },
    { id: "api", label: "FirstLine API", where: "Your Mac, later Azure" },
    { id: "agent", label: "Agent", where: "Inside the API" },
    { id: "services", label: "Services", where: "EU" },
    { id: "models", label: "Models", where: "EU, no prompts kept" },
  ],
  pieces: [
    DASHBOARD,
    {
      id: "api",
      zone: "api",
      name: "FastAPI",
      role: "The calls the dashboard makes. No triage logic of its own",
      code: "backend/main.py",
      icon: "api",
    },
    {
      id: "board",
      zone: "api",
      name: "Queue board",
      role: "Works a batch overnight, one ticket at a time",
      code: "backend/queue_board.py",
      icon: "api",
    },
    {
      id: "graph",
      zone: "agent",
      name: "LangGraph route",
      role: "Search, the model's loop, rules, then a person's gate",
      code: "agent/graph.py",
      icon: "graph",
    },
    {
      id: "tools",
      zone: "agent",
      name: "Read-only lookups",
      role: "Playbooks, staff records, past incidents, checks",
      code: "agent/lookups.py",
      icon: "tools",
    },
    {
      id: "rules",
      zone: "agent",
      name: "Rules in code",
      role: "Overrule the model, such as SEC-04 on lockouts",
      code: "agent/rules.py",
      icon: "rules",
    },
    {
      id: "qdrant",
      zone: "services",
      name: "Qdrant",
      role: "The playbooks' sections, found by meaning",
      code: "agent/retrieval.py",
      icon: "search",
    },
    {
      id: "supabase",
      zone: "services",
      name: "Supabase",
      role: "Tickets, reviews, the audit trail and paused runs",
      code: "backend/store.py",
      icon: "store",
    },
    {
      id: "langfuse",
      zone: "services",
      name: "Langfuse",
      role: "A trace of every run, personal data masked",
      code: "agent/tracing.py",
      icon: "trace",
    },
    {
      id: "llm",
      zone: "models",
      name: "Gemini 3.1 Flash-Lite",
      role: "Decides what to look up and what to do, via OpenRouter",
      code: "agent/models.py",
      icon: "model",
    },
    {
      id: "embed",
      zone: "models",
      name: "Embeddings",
      role: "Turn requests and playbooks into vectors",
      code: "agent/retrieval.py",
      icon: "model",
    },
  ],
  links: [
    { id: "d-api", from: "dashboard", to: "api", label: "HTTP" },
    { id: "api-graph", from: "api", to: "graph" },
    { id: "board-graph", from: "board", to: "graph" },
    { id: "graph-tools", from: "graph", to: "tools" },
    { id: "graph-rules", from: "graph", to: "rules" },
    { id: "graph-llm", from: "graph", to: "llm" },
    { id: "tools-qdrant", from: "tools", to: "qdrant" },
    { id: "qdrant-embed", from: "qdrant", to: "embed" },
    { id: "graph-supabase", from: "graph", to: "supabase" },
    { id: "graph-langfuse", from: "graph", to: "langfuse" },
  ],
  hops: [
    {
      text: "Mia asks in the Assistant. The dashboard sends it to the API.",
      pieces: ["dashboard", "api"],
      links: ["d-api"],
    },
    {
      text: "The API starts the route. It has no triage logic of its own.",
      pieces: ["api", "graph"],
      links: ["api-graph"],
    },
    {
      text: "The route searches the playbooks by meaning.",
      pieces: ["graph", "tools", "qdrant", "embed"],
      links: ["graph-tools", "tools-qdrant", "qdrant-embed"],
    },
    {
      text: "The model chooses what to look up next, and when it knows enough.",
      pieces: ["graph", "llm", "tools"],
      links: ["graph-llm", "graph-tools"],
    },
    {
      text: "Rules in code check the proposal. The model can't argue with them.",
      pieces: ["graph", "rules"],
      links: ["graph-rules"],
    },
    {
      text: "The run pauses at Mia's gate and is saved, then traced.",
      pieces: ["graph", "supabase", "langfuse"],
      links: ["graph-supabase", "graph-langfuse"],
    },
    {
      text: "Mia sees the proposal. Nothing runs until she confirms.",
      pieces: ["dashboard", "api"],
      links: ["d-api"],
    },
  ],
};

const DEMO: Architecture = {
  summary:
    "The same dashboard on its own port, replaying snapshots of the API. No model, no server, nothing written.",
  zones: [
    { id: "browser", label: "Browser", where: "Visitor" },
    {
      id: "files",
      label: "Static files",
      where: "Any host, such as Cloudflare Pages",
    },
    { id: "build", label: "Built once", where: "Your Mac" },
  ],
  pieces: [
    DASHBOARD,
    {
      id: "snapshots",
      zone: "files",
      name: "Page snapshots",
      role: "What each page's GET answered, as JSON",
      code: "dashboard/demo-data/demo/",
      icon: "files",
    },
    {
      id: "recordings",
      zone: "files",
      name: "Recorded runs",
      role: "Each example and the batch, frame by frame, with their timing",
      code: "dashboard/src/demo.ts",
      icon: "files",
    },
    {
      id: "exporter",
      zone: "build",
      name: "Snapshot exporter",
      role: "Asks the API every question the demo will, and saves the answers",
      code: "backend/export_demo.py",
      icon: "api",
    },
    {
      id: "api",
      zone: "build",
      name: "FirstLine API",
      role: "The prototype's API, live or the free stub, only while exporting",
      code: "backend/main.py",
      icon: "api",
    },
  ],
  links: [
    { id: "d-snap", from: "dashboard", to: "snapshots", label: "reads" },
    { id: "d-rec", from: "dashboard", to: "recordings", label: "replays" },
    { id: "exp-snap", from: "exporter", to: "snapshots", label: "writes" },
    { id: "exp-rec", from: "exporter", to: "recordings", label: "writes" },
    { id: "exp-api", from: "exporter", to: "api", label: "asks" },
  ],
  hops: [
    {
      text: "Once, before a demo: the exporter asks the API every question the demo will.",
      pieces: ["exporter", "api"],
      links: ["exp-api"],
    },
    {
      text: "It saves each answer, and records each run frame by frame.",
      pieces: ["exporter", "snapshots", "recordings"],
      links: ["exp-snap", "exp-rec"],
    },
    {
      text: "A visitor opens the demo. Each page reads its snapshot.",
      pieces: ["dashboard", "snapshots"],
      links: ["d-snap"],
    },
    {
      text: "Mia's request replays its recording, at its real pace. Nothing is sent.",
      pieces: ["dashboard", "recordings"],
      links: ["d-rec"],
    },
  ],
};

export const BUILDS: Record<Build, Architecture> = {
  prototype: PROTOTYPE,
  demo: DEMO,
};

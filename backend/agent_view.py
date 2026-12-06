"""The agent's internals, read from the code that runs them: each mode, the search,
the model call and its form, the lookups, the tools, the rules and the stack.

Every number and name here comes from the agent's own modules or a saved run, so the
page can't drift from what runs. The words that explain them are kept short.
"""

from fastapi import APIRouter

from agent import config, loop, retrieval
from agent.decision import DECISION_TOOL_NAME, Decision
from agent.tool_schemas import ESCALATION_TOOL, SENSITIVE
from backend import overview, queue_board
from evals import retrieval_score, runner
from evals.runner import Mode

router = APIRouter()

# The Assistant is measured on chat requests, the Queue on desk tickets.
MEASURED_ON: dict[Mode, str] = {"assistant": "front_door", "queue": "dev"}

# What each technique is, in plain words, and where it stands. Measured on 19
# November 2026: briefs/search-techniques.md and docs/DECISIONS.md have the numbers.
TECHNIQUES = [
    {
        "name": "Search by meaning",
        "technical": "dense embeddings",
        "status": "in use",
        "does": "The request and every guide section become vectors; the closest win.",
    },
    {
        "name": "The match bar",
        "technical": "score threshold and margin",
        "status": "in use",
        "does": "A guide counts only if it scores high, or clearly beats the next.",
    },
    {
        "name": "A model that reads German",
        "technical": "multilingual hosted embeddings",
        "status": "in use",
        "does": "OpenAI's text-embedding-3-small, not an English-only local model.",
    },
    {
        "name": "Search again in its own words",
        "technical": "query rewriting",
        "status": "in use",
        "does": "When the first search misses, the loop rewrites it and tries again.",
    },
    {
        "name": "Keywords beside meaning",
        "technical": "hybrid search, BM25",
        "status": "measured, not adopted",
        "does": "A few more guides found, but unfamiliar problems matched wrongly.",
    },
    {
        "name": "A second look at the best few",
        "technical": "cross-encoder reranking",
        "status": "proposed",
        "does": "A slower model rescores the top sections. Not measured yet.",
    },
]

STACK = [
    {
        "name": "LangGraph",
        "role": "The route: each step a node, paused at every gate and resumed later",
        "where": "agent/graph.py",
    },
    {
        "name": "LangChain",
        "role": "One interface to every model provider, and the embeddings",
        "where": "agent/models.py",
    },
    {
        "name": "Pydantic",
        "role": "The decision form and each lookup's inputs, checked before use",
        "where": "agent/decision.py, agent/loop.py",
    },
    {
        "name": "OpenAI embeddings",
        "role": "Turn guides and requests into vectors, in German as well as English",
        "where": "agent/retrieval.py",
    },
    {
        "name": "Qdrant",
        "role": "Holds the guide sections and finds the closest",
        "where": "agent/retrieval.py",
    },
    {
        "name": "Supabase",
        "role": "Tickets, decisions, reviews, the audit trail and paused runs",
        "where": "backend/store.py",
    },
    {
        "name": "Langfuse",
        "role": "A trace of every run, with personal data masked",
        "where": "agent/tracing.py",
    },
    {
        "name": "FastAPI",
        "role": "The API the dashboard calls. No triage logic of its own",
        "where": "backend/",
    },
    {
        "name": "React",
        "role": "This dashboard",
        "where": "dashboard/",
    },
]


def _measured(mode: Mode, model: str) -> dict | None:
    run = runner.newest_full(MEASURED_ON[mode], model, mode)
    if run is None:
        return None
    s = run["summary"]
    return {
        "run": run["id"],
        "set": run["set"],
        "n": s["n"],
        "action_accuracy": s["action_accuracy"],
        "time_p50_sec": s.get("time_p50_sec", s["time_per_ticket_sec"]),
        "cost_per_ticket_chf": s["cost_per_ticket_chf"],
    }


def modes() -> dict[str, dict]:
    """How each mode runs a request, with what its newest full run measured."""
    assistant = config.model_name()
    return {
        "assistant": {
            "who": "An employee, in chat, waiting for the answer",
            "design": config.ASSISTANT_DESIGN,
            "model": assistant,
            "lookups": config.MAX_LOOKUPS,
            "limit": f"CHF {config.MAX_LOOP_CHF:.2f} of lookups a request",
            "approves": "The employee approves a routine fix for their own account",
            "sensitive": "Becomes a ticket for the Queue",
            "ends": "Solved in chat, or handed over with the ticket filled in",
            "measured": _measured("assistant", assistant),
        },
        "queue": {
            "who": "Tickets the Assistant handed over, worked overnight",
            "design": config.DEFAULT_DESIGN,
            "model": config.queue_model(),
            "lookups": config.MAX_LOOKUPS if config.DEFAULT_DESIGN == "loop" else 0,
            "limit": f"CHF {queue_board.batch_cap_chf():.2f} a batch",
            "approves": "A technician approves or corrects every proposal",
            "sensitive": "Proposed to a technician, who decides",
            "ends": "A proposal a technician approved, rerouted or rejected",
            "measured": _measured("queue", config.queue_model()),
        },
    }


def form() -> list[dict]:
    """The decision form's fields, in the order the model fills them."""
    fields = []
    for name, field in Decision.model_fields.items():
        if name == "path":
            does = "One of Self-serve, Auto-fix, Escalate or Out of scope."
        elif name == "priority":
            does = "P3-Normal unless the impact says otherwise."
        else:
            does = field.description or ""
        fields.append({"name": name, "does": does, "required": field.is_required()})
    return fields


def lookups() -> list[dict]:
    """The read-only lookups the loop may call before it decides."""
    return [
        {
            "name": name,
            "does": loop.DESCRIPTIONS[name],
            "takes": list(schema.model_fields),
        }
        for name, schema in loop.ARGUMENTS.items()
    ]


def tools() -> list[dict]:
    """Every tool the model can propose, and who approves it in each mode."""
    rows = []
    for tool in overview.tools():
        if tool["name"] == ESCALATION_TOOL:
            assistant = "Fills in the ticket; the employee confirms it"
            queue = "Routes the ticket; a technician approves"
        elif tool["tier"] == SENSITIVE:
            assistant = "Not run: becomes a ticket"
            queue = "A technician approves"
        else:
            assistant = "The employee approves"
            queue = "A technician approves"
        rows.append({**tool, "assistant": assistant, "queue": queue})
    return rows


def _chat_scores() -> dict[str, dict]:
    """The newest search score on chat requests for each embedding model."""
    newest: dict[str, dict] = {}
    for run in retrieval_score.load_runs():
        if run["set"] == "front_door":
            model = run.get("embedding_model", retrieval.LOCAL_MODEL)
            newest.setdefault(model, run["summary"])
    return newest


def search() -> dict:
    """How search works and how well it does, with the model in use."""
    latest = {}
    for run in retrieval_score.load_runs():
        latest.setdefault(run["set"], run)
    return {
        "embedding_model": retrieval.embedding_model(),
        "hosted": retrieval.embedding_model() == retrieval.HOSTED_MODEL,
        "bar": retrieval.bar()._asdict(),
        "top_k": retrieval.TOP_K,
        "sections": retrieval.section_count(),
        "scores": {
            name: {
                "summary": run["summary"],
                "embedding_model": run.get("embedding_model", retrieval.LOCAL_MODEL),
            }
            for name, run in latest.items()
            if name in ("front_door", "dev", "unseen_dev")
        },
        "chat_by_model": _chat_scores(),
        "techniques": TECHNIQUES,
    }


@router.get("/api/agent", operation_id="read_agent")
def read_agent() -> dict:
    """The agent's internals: modes, search, model call, lookups, tools and rules."""
    return {
        "modes": modes(),
        "search": search(),
        "call": {
            "tool": DECISION_TOOL_NAME,
            "form": form(),
            "max_lookups": config.MAX_LOOKUPS,
        },
        "lookups": lookups(),
        "tools": tools(),
        "rules": overview.rules_list(),
        "stack": STACK,
        "limits": overview.LIMITS,
    }

"""The audit trail: every decision on the Queue's board, as a security officer reads it.

For each ticket it says what the agent proposed, which rule in code changed it, who
decided and what ran, which model read the ticket and where that model runs, and which
personal details the ticket's text held. It reads the board, which reads the record in
Supabase, so nothing here is stored twice.

The requester is a role and a pseudonym, never a name: the revFADP and Article 26 of
Ordinance 3 to the Labour Act ask that a trail like this doesn't track one employee
(`docs/SWISS.md`). The ticket's text is returned in pieces, with each personal detail
marked, so the dashboard can mask it and say what reached the model. The title and
the agent's reasoning come in pieces too, since either can name the requester.
"""

import hashlib
import re

from fastapi import APIRouter

from agent import models
from agent.tool_schemas import SENSITIVE, TOOL_POLICY
from agent.tracing import MASKS
from backend import queue_board

# The teams whose tickets touch access or security, whatever the agent proposed.
GUARDED_QUEUES = {"IAM-ACCESS", "SEC-POLICY", "SEC-INCIDENT"}
SHORTEST_NAME = 3  # a shorter part of a name, such as "Li", would mark ordinary words

router = APIRouter()


def pseudonym(requester_id: str) -> str:
    """A stable stand-in for a person, the same on every row and every day."""
    digest = hashlib.sha256(requester_id.encode()).hexdigest()[:4].upper()
    return f"Employee {digest}"


def pieces(text: str, name: str | None) -> list[dict]:
    """The text in order, each personal detail a piece of its own with its kind:
    the requester's name, and the emails, employee ids and IP addresses the trace
    masks (`agent/tracing.py`)."""
    patterns = [(pattern, label.strip("[]")) for pattern, label in MASKS]
    if name:
        names = [
            re.escape(part)
            for part in (name, *name.split())
            if len(part) >= SHORTEST_NAME
        ]
        patterns.insert(0, (re.compile(r"\b(?:" + "|".join(names) + r")\b"), "name"))
    found: list[tuple[int, int, str]] = []
    for pattern, kind in patterns:
        for match in pattern.finditer(text):
            span = match.span()
            if all(span[1] <= a or span[0] >= b for a, b, _ in found):
                found.append((*span, kind))
    out: list[dict] = []
    at = 0
    for start, end, kind in sorted(found):
        if start > at:
            out.append({"text": text[at:start], "kind": None})
        out.append({"text": text[start:end], "kind": kind})
        at = end
    if at < len(text):
        out.append({"text": text[at:], "kind": None})
    return out


def where(model: str | None) -> dict:
    """Which model read the ticket, and where it runs."""
    known = models.MODELS.get(model or "")
    region = known.region if known else "unconfirmed"
    return {
        "name": model,
        "label": models.label(model) if known and model else model,
        "region": region,
        "provider": known.provider if known else None,
        "local": region == "local",
    }


def guarded(decision: dict) -> bool:
    """Whether a decision touched access or security: a sensitive fix, a team that
    guards access, or a rule in code that stepped in."""
    tool = decision.get("tool")
    sensitive = TOOL_POLICY.get(tool or "", {}).get("tier") == SENSITIVE
    return (
        sensitive or decision.get("queue") in GUARDED_QUEUES or bool(decision["rule"])
    )


def entry(ticket: dict) -> dict:
    """One decision on the trail."""
    decision = ticket["decision"]
    review = ticket["review"]
    requester = ticket["requester"]
    rule = decision["rule"]
    role = ", ".join(x for x in (requester["department"], requester["office"]) if x)
    return {
        "id": ticket["id"],
        "origin": ticket["origin"],
        "at": review["at"] if review else ticket["submitted_at"],
        "requester": {"pseudonym": pseudonym(requester["id"]), "role": role},
        "title": pieces(ticket["title"], requester["name"]),
        "proposed": {
            "path": decision["path"],
            "cause": decision["cause"],
            "tool": decision["tool"],
            "queue": decision["queue"],
            "reasoning": pieces(decision["reasoning"] or "", requester["name"]),
        },
        "rule": (
            {"name": rule["rule"], "reason": rule["reason"], "code": rule["code"]}
            if rule
            else None
        ),
        "guarded": guarded(decision),
        "person": (
            {
                "verdict": review["verdict"],
                "note": review["note"],
                "seconds": review["seconds"],
                "queue": review["queue"],
                "outcome": (review["outcome"] or {}).get("detail"),
            }
            if review
            else None
        ),
        "model": where(decision.get("model")),
        "cost_chf": ticket["cost_chf"],
        "has_trace": bool(ticket["trace_id"]),
        "read": pieces(
            f"{ticket['title']}\n\n{ticket['description']}", requester["name"]
        ),
    }


def counts(entries: list[dict]) -> dict:
    """The trail's totals, each counted from the same entries."""
    decided = [e for e in entries if e["person"]]
    return {
        "decisions": len(entries),
        "by_person": len(decided),
        "waiting": len(entries) - len(decided),
        "overridden": sum(e["person"]["verdict"] != "approved" for e in decided),
        "guarded": sum(e["guarded"] for e in entries),
        "guarded_by_person": sum(e["guarded"] for e in decided),
        "abroad": sum(not e["model"]["local"] for e in entries),
    }


@router.get("/api/audit", operation_id="read_audit")
def read_audit() -> dict:
    """Every decision on the board: who proposed it, who decided, and what left."""
    tickets = queue_board.board.view()["tickets"]
    entries = [entry(t) for t in tickets if t["decision"]]
    entries.sort(key=lambda e: e["at"], reverse=True)
    return {"entries": entries, "counts": counts(entries)}

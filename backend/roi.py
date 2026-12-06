"""The ROI Calculator's inputs: what a reader can move, what is held fixed and why,
and how the tickets split by kind of problem. It reads no evaluation, so the page is
a calculator at the reader's numbers, never a report of ours.

One desk: every ticket starts in the Assistant, which closes a share; the rest reach
the Queue with a handover, where a share of proposals is approved unchanged. Each
outcome saves the minutes `evals/utility.py` sets against a desk with no AI, for the
technician and the employee, so the calculator and Evaluation value a ticket the same
way. The sums are done in the browser, in `dashboard/src/roi.ts`, so every slider
moves every figure at once.
"""

import json
from collections import Counter
from typing import Literal

from fastapi import APIRouter

from agent import config
from evals import retrieval_score, utility

router = APIRouter()

Quadrant = Literal["eliminate", "automate", "simplify", "increase"]

# The value–irritant matrix: for each kind of problem, whether a ticket about it
# helps the employee, helps the desk, both or neither. An assumption, written once.
QUADRANTS: dict[str, tuple[Quadrant, str]] = {
    "CES": (
        "eliminate",
        "A certificate expired that nobody renewed: renew them on time",
    ),
    "AIT": ("eliminate", "An integration times out: fix it where it fails"),
    "WCI": ("eliminate", "Expired server certificates and one crowded access point"),
    "DRF": ("eliminate", "Stale DNS records: a symptom of changes not cleaned up"),
    "PDQ": ("eliminate", "Print queues stick on known servers: fix the servers"),
    "ALP": ("automate", "A lockout the employee can clear with the right steps"),
    "SIB": (
        "automate",
        "Software from Company Portal, a few clicks the employee can do",
    ),
    "VDA": ("automate", "A stale VPN profile, reset once the employee says yes"),
    "OES": ("automate", "A mailbox that won't sync, with well-known steps"),
    "SML": ("automate", "An MFA device to register again, by the employee"),
    "DCP": ("automate", "A compliance check to rerun, with known steps"),
    "SDA": ("simplify", "Access needs the owner's approval: make the request easy"),
    "EDE": ("simplify", "Recovery keys the desk needs on record: collect them simply"),
    "LPD": ("increase", "Diagnosing a slow laptop is where an engineer adds value"),
}

DEFAULTS = {
    "staff": 630,
    "tickets_per_person": 1.5,
    "tech_chf_per_hour": utility.TECH_CHF_PER_MIN * 60,
    "employee_chf_per_hour": utility.EMPLOYEE_CHF_PER_MIN * 60,
    "closed_share": 0.2,
    "approved_share": 0.7,
}

APPROVED_MINUTES = utility.ROUTED / utility.TECH_CHF_PER_MIN  # the right team, set
REVIEW_MINUTES = utility.REVIEW / utility.TECH_CHF_PER_MIN  # a glance at a proposal

FIXED = {
    # (technician, employee) minutes saved against the reference desk.
    "minutes": {
        "closed": utility.MINUTES["closed"],
        "handover": utility.MINUTES["handover"],
        "failed_try": utility.MINUTES["try"],
        "approved": (APPROVED_MINUTES, 0),
    },
    "failed_per_close": 0.5,  # one try that doesn't work for every two that close
    "review_minutes": REVIEW_MINUTES,
    "platform_chf_month": 500,
    "teaching_hours_month": 8,
    "upkeep_hours_week": 4,
    "integration_chf": 30_000,
    "integration_years": 3,
}

SOURCES = {
    "staff": "CorpLabs' staff accounts",
    "tickets_per_person": "A common service-desk rate, where 1 to 2 is usual",
    "tech_chf_per_hour": "A technician, fully loaded, assumed",
    "employee_chf_per_hour": "An employee, fully loaded, assumed",
    "closed_share": "A modest target for IT self-service, not our measured rate",
    "approved_share": "A modest target, not our measured rate",
    "minutes": "The reference desk in evals/utility.py: 35 technician and 20 "
    "employee minutes a ticket, 15 and 4 saved by a handover",
    "costs": "Assumed: models and hosting, an engineer teaching it and keeping it "
    "running, and the integration spread over three years",
}


def families() -> list[dict]:
    """Each kind of problem's share of the imported tickets, with its quadrant."""
    names = retrieval_score.load_families()
    tickets = json.loads((config.TICKETS_DIR / "tickets.json").read_text())
    counts = Counter(t["id"].split("-")[1] for t in tickets)
    total = sum(counts.values())
    return [
        {
            "code": code,
            "name": names[code]["name"],
            "share": counts[code] / total,
            "quadrant": QUADRANTS[code][0],
            "why": QUADRANTS[code][1],
        }
        for code in sorted(counts, key=lambda c: -counts[c])
    ]


@router.get("/api/roi", operation_id="read_roi_inputs")
def read_roi() -> dict:
    """The ROI Calculator's defaults, what it holds fixed and why, and the kinds of
    problem with their share of tickets and their quadrant."""
    return {
        "defaults": DEFAULTS,
        "fixed": FIXED,
        "sources": SOURCES,
        "families": families(),
    }

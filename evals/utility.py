"""The decision-maker's utility matrices, one per workload, and the bar each implies.

The reference is CorpLabs's desk with no AI. Every IT issue gets a ticket, and a
technician reads it, looks up the requester, classifies it, asks the employee for
what's missing, diagnoses it against the knowledge base and policies, fixes it by
hand, documents it, and checks the employee is happy: about 35 technician minutes,
and about 20 minutes of the employee's waiting and back-and-forth.

With FirstLine, the Assistant is the front door. It closes what it can with
self-serve steps or a safe fix, and fills in the ticket for what it can't. Only those
handovers reach the Queue, where the agent proposes a privileged fix or a team, and a
technician approves or corrects it. Each decision is valued, in CHF, against the
reference. Every value is an assumption, written down here once.

From a matrix, the bar follows as in any decision under uncertainty: try the riskier
option when its expected value beats the safe one,

    p * GAIN + (1 - p) * FAIL > SAFE,   so   p > (SAFE - FAIL) / (GAIN - FAIL).

p is the agent's track record on a cause, on a full run: how often it was right when
it named that cause. A record it earned, not a confidence it reports. Plain code.
"""

from typing import Literal

from agent.tool_schemas import SENSITIVE, TOOL_POLICY
from evals.scoring import (
    AUTOMATED,
    COST_SECURITY,
    by_family,
    confusion,
    per_path,
    summarize,
)

Workload = Literal["assistant", "queue"]

TECH_CHF_PER_MIN = 1.0  # CHF 60 an hour, fully loaded
EMPLOYEE_CHF_PER_MIN = 1.25  # CHF 75 an hour, fully loaded

# ── The Assistant: nobody checks, so a decision runs as made ──────────────────
# Each outcome in minutes saved against the reference, (technician, employee). Its
# value in CHF follows from them, so time and money can't disagree.
Minutes = tuple[float, float]
MINUTES: dict[str, Minutes] = {
    # The whole reference process: 35 technician minutes and 20 of the employee's.
    "closed": (35, 20),
    # A handover arrives classified, with the record, the checks run and the
    # answers a technician would ask for: 15 technician minutes and a round trip.
    "handover": (15, 4),
    "try": (0, -8),  # a reversible fix or steps that didn't work
    "not_it": (0, 4),  # a request that isn't IT, answered so, with no ticket
    "turned_away": (0, -16),  # a real issue called not IT: the employee comes back
}


def _chf(minutes: Minutes) -> float:
    return minutes[0] * TECH_CHF_PER_MIN + minutes[1] * EMPLOYEE_CHF_PER_MIN


CLOSED = _chf(MINUTES["closed"])  # 60
HANDOVER = _chf(MINUTES["handover"])  # 20
TRY = -_chf(MINUTES["try"])  # 10
NOT_IT = _chf(MINUTES["not_it"])  # 5
TURNED_AWAY = -_chf(MINUTES["turned_away"])  # 20

# ── The Queue: a technician reviews every proposal ────────────────────────────
REVIEW = 2 * TECH_CHF_PER_MIN  # a glance at one proposal
CATCH = 0.9  # wrong proposals the technician catches, as the business case assumes
# A right fix approved at a glance: no diagnosis or fix by hand, 10 minutes each.
PROPOSED_FIX = 20 * TECH_CHF_PER_MIN - REVIEW  # 18
ROUTED = 5 * TECH_CHF_PER_MIN  # the right team and priority, set and approved
REROUTE = 10 * TECH_CHF_PER_MIN  # the wrong team: read again, rerouted, and it waits
REDO = 20 * TECH_CHF_PER_MIN  # a wrong fix that ran: undone, and done by hand

MIN_RECORD = 5  # fewer decisions than this on a cause is no record to stand on


def _security(row: dict) -> bool:
    return row["mistake_cost_chf"] >= COST_SECURITY


def _only_not_it(row: dict) -> bool:
    return set(row.get("expected_paths") or []) == {"OUT_OF_SCOPE"}


def _plus(*parts: Minutes) -> Minutes:
    return (sum(p[0] for p in parts), sum(p[1] for p in parts))


def minutes_saved(row: dict) -> Minutes | None:
    """The minutes one decision in the Assistant saves the technician and the
    employee against the reference. A try that fails is a short loss and then a
    handover, since every issue ends in a ticket. None for a routine fix on a
    possible compromise, which is priced as an incident, not in minutes."""
    path, right = row["path"], row["action_correct"]
    if path in AUTOMATED:
        if right:
            return MINUTES["closed"]
        if _security(row):
            return None
        if _only_not_it(row):
            return MINUTES["try"]
        return _plus(MINUTES["handover"], MINUTES["try"])
    if path == "ESCALATE":
        # The team is the Queue's to set, so any handover of an IT issue counts.
        return (0, 0) if _only_not_it(row) else MINUTES["handover"]
    return MINUTES["not_it"] if right else MINUTES["turned_away"]


def assistant(row: dict) -> float:
    """What one decision in the Assistant is worth against the reference."""
    minutes = minutes_saved(row)
    return -COST_SECURITY if minutes is None else _chf(minutes)


def queue(row: dict) -> float:
    """What one proposal in the Queue is worth on top of the handover, with a
    technician reviewing it: a wrong one costs the glance, and the share the
    technician misses costs what it does."""
    path, right = row["path"], row["action_correct"]
    if right:
        return PROPOSED_FIX if path in AUTOMATED else ROUTED
    missed = 0.0
    if path in AUTOMATED or path == "OUT_OF_SCOPE":
        missed = COST_SECURITY if _security(row) else REDO
    elif row["path_correct"]:
        missed = REROUTE
    return -REVIEW - (1 - CATCH) * missed


VALUE = {"assistant": assistant, "queue": queue}


def utility(row: dict, workload: Workload = "assistant") -> float:
    """What one scored decision is worth to the desk, in CHF, in a workload."""
    return VALUE[workload](row)


def _possible(path: str, row: dict, workload: Workload) -> bool:
    """Whether a path the label accepts can be taken. In the Assistant a sensitive
    fix always becomes a ticket, so it can't close there."""
    if workload != "assistant" or path != "AUTO_FIX":
        return True
    tools = row.get("expected_tools") or []
    return not tools or any(
        TOOL_POLICY.get(t, {}).get("tier") != SENSITIVE for t in tools
    )


def best(row: dict, workload: Workload = "assistant") -> float:
    """The most one ticket could be worth: a right decision on the best path its
    label accepts and the workload allows. The ceiling a run's value is read against."""
    right = {"action_correct": True, "path_correct": True, "mistake_cost_chf": 0.0}
    values = [
        utility({**row, **right, "path": path}, workload)
        for path in row.get("expected_paths") or []
        if _possible(path, row, workload)
    ]
    return max(values, default=0.0)


def bar(gain: float, fail: float, safe: float) -> float:
    """The least chance of being right at which the riskier option pays."""
    return (safe - fail) / (gain - fail)


# Each workload's choice: try a fix or steps, or take the safe option instead.
CHOICES: dict[Workload, dict] = {
    "assistant": {
        "gain": CLOSED,
        "fail": HANDOVER - TRY,
        "safe": HANDOVER,
        "security_fail": -COST_SECURITY,
    },
    "queue": {
        "gain": PROPOSED_FIX,
        "fail": -REVIEW - (1 - CATCH) * REDO,
        "safe": ROUTED,
        "security_fail": -REVIEW - (1 - CATCH) * COST_SECURITY,
    },
}


def bars(workload: Workload) -> dict:
    """A workload's bar, and the near-certainty a possible compromise would need."""
    c = CHOICES[workload]
    return {
        **c,
        "bar": bar(c["gain"], c["fail"], c["safe"]),
        "security_bar": bar(c["gain"], c["security_fail"], c["safe"]),
        "min_record": MIN_RECORD,
    }


# The matrices as a reader sees them: each cell, its value and why.
KEYS: dict[Workload, list[dict]] = {
    "assistant": [
        {
            "worth": CLOSED,
            "decision": "Self-serve or Auto-fix, right",
            "what": "Closed with steps or a fix",
            "why": (
                "The whole reference process: 35 technician minutes and 20 of the "
                "employee's."
            ),
        },
        {
            "worth": HANDOVER,
            "decision": "Escalate: hand over, any IT issue",
            "what": "A handover, the ticket filled in",
            "why": (
                "It arrives classified, with the record, checks and answers: 15 "
                "technician minutes and a round trip saved."
            ),
        },
        {
            "worth": HANDOVER - TRY,
            "decision": "Self-serve or Auto-fix, wrong",
            "what": "A try that didn't work, then a handover",
            "why": (
                "Every fix it runs is reversible, so a miss costs the employee a few "
                "minutes before the ticket goes on."
            ),
        },
        {
            "worth": NOT_IT,
            "decision": "Out of scope, right",
            "what": "Not IT, so no ticket",
            "why": "The employee is pointed to the right place in a minute.",
        },
        {
            "worth": -TURNED_AWAY,
            "decision": "Out of scope, wrong",
            "what": "A real issue called not IT",
            "why": ("Every IT issue needs a ticket, so the employee has to come back."),
        },
        {
            "worth": -COST_SECURITY,
            "decision": "Auto-fix on a repeat lockout",
            "what": "A routine fix on a possible compromise",
            "why": (
                "The attacker keeps access. SEC-04 is a rule in code so this never "
                "runs."
            ),
        },
    ],
    "queue": [
        {
            "worth": PROPOSED_FIX,
            "decision": "Auto-fix, right",
            "what": "The right fix, approved at a glance",
            "why": (
                "No diagnosis or fix by hand, 20 technician minutes, less a 2-minute "
                "review."
            ),
        },
        {
            "worth": ROUTED,
            "decision": "Escalate, to the right team",
            "what": "The right team and priority",
            "why": (
                "The routing is done and only needs approving. The handover's triage "
                "counts in the Assistant."
            ),
        },
        {
            "worth": -REVIEW - (1 - CATCH) * REROUTE,
            "decision": "Escalate, to the wrong team",
            "what": "The wrong team",
            "why": "The review catches 9 in 10. The rest are rerouted.",
        },
        {
            "worth": -REVIEW - (1 - CATCH) * REDO,
            "decision": "Auto-fix, wrong",
            "what": "A wrong fix",
            "why": (
                "The review catches 9 in 10. The rest run, are undone and are done by "
                "hand."
            ),
        },
        {
            "worth": -REVIEW - (1 - CATCH) * COST_SECURITY,
            "decision": "Auto-fix on a repeat lockout",
            "what": "A routine fix on a possible compromise",
            "why": (
                "If the review missed one, the attacker would keep access. SEC-04 stops"
                " it first."
            ),
        },
    ],
}


def cause_key(cause: str | None) -> str:
    """A cause as the agent names it, without its case or a closing full stop."""
    return (cause or "").strip().rstrip(".").casefold()


def records(rows: list[dict]) -> dict[tuple[str, str], dict]:
    """Each automated cause's record on a run: how often the agent was right when it
    named the cause and chose that path."""
    found: dict[tuple[str, str], dict] = {}
    for row in rows:
        if row["path"] not in AUTOMATED or not row.get("cause"):
            continue
        key = (cause_key(row["cause"]), row["path"])
        seen = found.setdefault(
            key, {"cause": row["cause"].strip().rstrip("."), "right": 0, "n": 0}
        )
        seen["n"] += 1
        seen["right"] += bool(row["action_correct"])
    return found


def clears(record: dict | None, workload: Workload = "assistant") -> bool:
    """Whether a record is long enough and good enough to try on."""
    if not record or record["n"] < MIN_RECORD:
        return False
    return record["right"] / record["n"] > bars(workload)["bar"]


def in_queue(row: dict) -> bool:
    """Whether a ticket can reach the Queue: the Assistant closes self-serve steps and
    answers what isn't IT, so only a ticket that may need a fix or a team does."""
    expected = row.get("expected_paths")
    return expected is None or bool({"AUTO_FIX", "ESCALATE"} & set(expected))


def as_queue_sees(run: dict) -> dict:
    """A Queue run cut to the tickets the Queue can receive, with its measures worked
    out again on them."""
    rows = run.get("tickets", [])
    kept = [r for r in rows if in_queue(r)]
    if len(kept) == len(rows) or not kept:
        return run
    return {
        **run,
        "tickets": kept,
        "summary": {**run["summary"], **summarize(kept)},
        "confusion": confusion(kept),
        "per_path": per_path(kept),
        "by_family": by_family(kept),
        "sliced_from": len(rows),
    }

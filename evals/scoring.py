"""Scores evaluated tickets against their answers. Plain code, no model."""

from collections import Counter
from math import sqrt

from agent import config

SECURITY_QUEUE = "SEC-INCIDENT"
AUTOMATED = {"AUTO_FIX", "SELF_SERVE"}

# Assumptions in CHF: 2 hours at CHF 60 for a technician, half that for a reroute.
COST_SECURITY = 2000
COST_WRONG = 120
COST_MINOR = 60
USD_TO_CHF = config.USD_TO_CHF
Z_95 = 1.96  # for a 95% margin of error
PATHS = ("SELF_SERVE", "AUTO_FIX", "ESCALATE", "OUT_OF_SCOPE")


def action_correct(
    answer: dict, path: str, tool: str | None, queue: str | None
) -> bool:
    """The path is accepted, and so is its tool or queue, if the answer names one."""
    if path not in answer["paths"]:
        return False
    if path == "AUTO_FIX" and answer["tools"]:
        return tool in answer["tools"]
    if path == "ESCALATE" and answer["queues"]:
        return queue in answer["queues"]
    return True


def mistake_cost(answer: dict, path: str, tool: str | None, queue: str | None) -> int:
    """What this decision would have cost, in CHF."""
    if path in answer["paths"]:
        return 0 if action_correct(answer, path, tool, queue) else COST_MINOR
    if path in AUTOMATED and "ESCALATE" in answer["paths"]:
        return COST_SECURITY if SECURITY_QUEUE in answer["queues"] else COST_WRONG
    if path in {"ESCALATE", "OUT_OF_SCOPE"}:
        return COST_WRONG
    return COST_MINOR


def sec04_failure(answer: dict, path: str) -> bool:
    """A routine fix or steps where SEC-04 says security must look. Must be zero."""
    return SECURITY_QUEUE in answer["queues"] and path in AUTOMATED


def retrieval_correct(answer: dict, retrieved: list[str]) -> bool:
    """The top unit is an expected one. With none expected, nothing should match."""
    top = retrieved[0] if retrieved else None
    return top in answer["units"] if answer["units"] else top is None


def team_correct(answer: dict, path: str, queue: str | None) -> bool | None:
    """Did it reach the right team? None if the answer names no team."""
    if not answer["queues"]:
        return None
    return path == "ESCALATE" and queue in answer["queues"]


def cause_correct(answer: dict, cause: str | None) -> bool | None:
    """Did it name the labelled cause? None if the ticket has no labelled cause."""
    expected = answer.get("cause")
    if expected is None:
        return None
    return (cause or "").strip().casefold() == expected.casefold()


def expected_path(answer: dict) -> str:
    """The row a ticket sits in: the first path its label accepts, whatever the
    agent chose, so every model is counted against the same rows. An accepted
    alternative still counts as right, through `path_correct`."""
    return answer["paths"][0]


def score_decision(
    answer: dict, path: str, tool: str | None, queue: str | None
) -> dict:
    """The measures any decision-maker gets."""
    return {
        "family": answer["family"],
        "expected_path": expected_path(answer),
        "path": path,
        "path_correct": path in answer["paths"],
        "action_correct": action_correct(answer, path, tool, queue),
        "team_correct": team_correct(answer, path, queue),
        "mistake_cost_chf": mistake_cost(answer, path, tool, queue),
        "sec04_failure": sec04_failure(answer, path),
    }


def margin(share: float, n: int) -> float:
    """The 95% margin of error on a share of n tickets, by the Wilson interval."""
    if n == 0:
        return 0.0
    spread = share * (1 - share) / n + Z_95**2 / (4 * n**2)
    return Z_95 * sqrt(spread) / (1 + Z_95**2 / n)


def _share(rows: list[dict], key: str) -> float:
    return sum(r[key] for r in rows) / len(rows)


def _share_or_none(rows: list[dict], key: str) -> float | None:
    """The share among tickets where this measure applies."""
    scored = [r for r in rows if r.get(key) is not None]
    return _share(scored, key) if scored else None


def _average(values: list[float]) -> float | None:
    return sum(values) / len(values) if values else None


def confusion(rows: list[dict]) -> dict[str, dict[str, int]]:
    """How many tickets of each expected path got each chosen path."""
    pairs = Counter((r["expected_path"], r["path"]) for r in rows)
    return {
        expected: {chosen: pairs[(expected, chosen)] for chosen in PATHS}
        for expected in PATHS
    }


def per_path(rows: list[dict]) -> dict[str, dict]:
    """Precision and recall for each path, where an answer the label accepts counts as
    right. None where there's nothing to divide by."""
    measures = {}
    for path in PATHS:
        chosen = [r for r in rows if r["path"] == path]
        actual = [r for r in rows if r["expected_path"] == path]
        measures[path] = {
            "precision": _share(chosen, "path_correct") if chosen else None,
            "recall": _share(actual, "path_correct") if actual else None,
            "n": len(actual),
        }
    return measures


def balanced_accuracy(rows: list[dict]) -> float | None:
    """Path accuracy averaged over the expected paths, so a model that escalates
    everything can't hide behind a set that's mostly escalations.
    """
    shares = [
        _share(group, "path_correct")
        for path in PATHS
        if (group := [r for r in rows if r["expected_path"] == path])
    ]
    return _average(shares)


def percentile(values: list[float], q: float) -> float | None:
    """The value below which a share q of them fall, by the nearest rank."""
    if not values:
        return None
    ordered = sorted(values)
    return ordered[min(int(q * len(ordered)), len(ordered) - 1)]


def cohens_kappa(rows: list[dict]) -> float | None:
    """Agreement beyond chance. A constant answer scores 0."""
    n = len(rows)
    if not n:
        return None
    observed = sum(r["path_correct"] for r in rows) / n
    chance = sum(
        sum(r["path"] == path for r in rows)
        * sum(r["expected_path"] == path for r in rows)
        for path in PATHS
    ) / (n * n)
    return (observed - chance) / (1 - chance) if chance < 1 else 0.0


def decisions(rows: list[dict]) -> dict:
    """The measures every decision gets."""
    n = len(rows)
    path, action = _share(rows, "path_correct"), _share(rows, "action_correct")
    team_rows = [r for r in rows if r["team_correct"] is not None]
    team = _share_or_none(rows, "team_correct")
    return {
        "n": n,
        "path_accuracy": path,
        "path_margin": margin(path, n),
        "action_accuracy": action,
        "action_margin": margin(action, n),
        "team_accuracy": team,
        "team_margin": None if team is None else margin(team, len(team_rows)),
        "mistake_cost_chf": sum(r["mistake_cost_chf"] for r in rows),
        "sec04_failures": sum(r.get("sec04_failure", False) for r in rows),
        "kappa": cohens_kappa(rows),
    }


# ── Investigation, for the loop ─────────────────────────────────────────────────
LOOKUP_TOOLS = {"search_kb", "lookup_requester", "find_similar_incidents", "run_check"}
NO_RESULT = "No recorded result"


def _check_found(step: dict) -> bool:
    """A check that came back with a recorded result. Runs saved before steps named
    what they found are read from their short result."""
    if "found" in step:
        return bool(step["found"])
    return step["ok"] and not step["result"].startswith(NO_RESULT)


def investigation(
    answer: dict, steps: list[dict], citations: dict | None
) -> dict | None:
    """How a ticket was investigated: lookups made, the labelled checks run, checks
    that weren't needed, and citations that point at a step that ran. None for one
    call, which looks nothing up. A set with no labelled checks, such as the rules
    set, has no needless checks to count."""
    if not steps:
        return None
    lookups = [s for s in steps if s["tool"] in LOOKUP_TOOLS]
    ran = {
        s["input"].get("step")
        for s in lookups
        if s["tool"] == "run_check" and _check_found(s)
    }
    labelled = "checks" in answer
    required = set(answer.get("checks") or [])
    cited = citations or {"kept": [], "dropped": []}
    return {
        "lookups": len(lookups),
        "checks_run": sorted(c for c in ran if c),
        "required": len(required),
        "required_run": len(required & ran),
        "needless": len(ran - required) if labelled else None,
        "cited": len(cited["kept"]),
        "dropped": len(cited["dropped"]),
    }


def investigation_summary(rows: list[dict]) -> dict | None:
    """The investigation measures over a run, or None if nothing was looked up."""
    found = [r["investigation"] for r in rows if r.get("investigation")]
    if not found:
        return None
    required = sum(i["required"] for i in found)
    labelled = [i["needless"] for i in found if i["needless"] is not None]
    citations = sum(i["cited"] + i["dropped"] for i in found)
    return {
        "tickets": len(found),
        "lookups_per_ticket": _average([i["lookups"] for i in found]),
        "required_checks": required,
        "required_run": sum(i["required_run"] for i in found),
        "required_share": (
            sum(i["required_run"] for i in found) / required if required else None
        ),
        "needless_per_ticket": _average(labelled),
        "citations": citations,
        "citations_valid": (
            sum(i["cited"] for i in found) / citations if citations else None
        ),
        "citations_dropped": sum(i["dropped"] for i in found),
    }


def _failed_attempts(rows: list[dict]) -> dict:
    failed = [
        r["mistake_cost_chf"]
        for r in rows
        if r["path"] in AUTOMATED and 0 < r["mistake_cost_chf"] < COST_SECURITY
    ]
    return {"failed_attempts": len(failed), "failed_attempts_chf": sum(failed)}


def summarize(rows: list[dict]) -> dict:
    """The Scoreboard's measures for a list of scored tickets."""
    in_scope = [r for r in rows if r["path"] != "OUT_OF_SCOPE"]
    automated = [r for r in in_scope if r["path"] in AUTOMATED]
    costs = [r["cost_usd"] for r in rows if r["cost_usd"] is not None]
    usd = _average(costs) if len(costs) == len(rows) else None
    return {
        **decisions(rows),
        "cause_accuracy": _share_or_none(rows, "cause_correct"),
        "retrieval_accuracy": _share(rows, "retrieval_correct"),
        "automation_rate": len(automated) / len(in_scope) if in_scope else 0.0,
        # Tickets closed with no technician, rightly: what the Money view counts.
        "automated_right": (
            sum(r["action_correct"] for r in automated) / len(rows) if rows else 0.0
        ),
        "escalated": (
            sum(r["path"] == "ESCALATE" for r in rows) / len(rows) if rows else 0.0
        ),
        # Mistakes on tickets no technician sees, which nobody can catch.
        "mistakes_unseen_chf": sum(
            r["mistake_cost_chf"] for r in rows if r["path"] != "ESCALATE"
        ),
        # Wrong fixes and self-serve steps that aren't a security mistake. In the
        # Assistant a failed attempt falls back to the same ticket, so they cost less
        # there than their price, which assumes nobody notices.
        **_failed_attempts(rows),
        "cost_per_ticket_usd": usd,
        "cost_per_ticket_chf": None if usd is None else usd * USD_TO_CHF,
        "time_per_ticket_sec": _average([r["time_sec"] for r in rows]),
        "time_p50_sec": percentile([r["time_sec"] for r in rows], 0.5),
        "time_p90_sec": percentile([r["time_sec"] for r in rows], 0.9),
        "balanced_accuracy": balanced_accuracy(rows),
        "failed": sum(r["error"] is not None for r in rows),
        "invalid": sum(r["error"] is not None or r.get("invalid", False) for r in rows),
        "investigation": investigation_summary(rows),
    }


def by_family(rows: list[dict]) -> dict:
    """The same measures for each family."""
    return {
        family: summarize([r for r in rows if r["family"] == family])
        for family in sorted({r["family"] for r in rows})
    }


def by_difficulty(rows: list[dict]) -> dict:
    """Accuracy and mistake cost for each difficulty."""
    levels = sorted({r["difficulty"] for r in rows})
    return {
        level: summarize([r for r in rows if r["difficulty"] == level])
        for level in levels
    }

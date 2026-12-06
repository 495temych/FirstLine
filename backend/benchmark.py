"""Which model to run on: every evaluated model, ranked by what it saves.

Each model's newest full run of a set is scored by net saving per ticket, from
`backend/economics.py`, so a security mistake weighs what it costs. A model with only
a sample run shows that, marked. A model is on the Pareto front when
no other model saves at least as much for no more money (or time), and beats it on one.

    uv run -m backend.benchmark          the development set
    uv run -m backend.benchmark --set unseen_dev
"""

import argparse

from fastapi import APIRouter

from agent import config
from agent.models import label
from backend import economics
from evals import runner, scoring

SETS = ("dev", "unseen_dev", "rules")
SET_NAMES = {"dev": "development", "unseen_dev": "unseen", "rules": "rules"}
MAIN_SET = "dev"  # where money is counted, on the real mix of requests
# Gates every pick must pass, in both workloads, set on 26 November 2026 before the
# held-out runs (docs/DECISIONS.md).
INVALID_LIMIT = 0.05  # share of development tickets with no readable decision
HOME_REGIONS = frozenset({"CH", "EU", "local"})  # docs/SWISS.md: Switzerland, then EU
GATES = (
    " It must make no security mistake on any set, give no readable decision on at"
    f" most {INVALID_LIMIT:.0%} of development tickets, and process prompts in"
    " Switzerland, the EU or on our own hardware."
)
RULE = (
    "The cheapest model on the cost front whose net saving on the development set is"
    " within the margin of the best, the faster of any at the same cost." + GATES
)
LOOP_RULE = (
    "Keep the loop for a model if, on the development sample, the low end of its net"
    " saving per ticket is above what one call saves on the same tickets, with no"
    " security mistake on any set, no more invalid answers than one call on the same"
    " tickets, at under CHF 0.10 a ticket."
)
LOOP_CEILING_CHF = 0.10
# The Assistant answers while the requester waits, so speed is part of its rule.
ASSISTANT_P90_SEC = 15.0
ASSISTANT_RULE = (
    "The model that saves the most per ticket on the"
    " development set, with 90% of tickets answered within"
    f" {ASSISTANT_P90_SEC:.0f} s and no loss on families with no playbook. Models"
    " within the margin of each other go to the faster." + GATES
)


def _workload(run: dict, mode: str) -> bool:
    """Whether a run belongs to a workload's benchmark: the Queue's in the Queue's
    design, the Assistant's in its own mode, which runs the loop."""
    if runner.mode_of(run) != mode:
        return False
    return mode == "assistant" or runner.design_of(run) == config.design()


def newest_runs(name: str, runs: list[dict], mode: str = "queue") -> dict[str, dict]:
    """Each model's newest full run of a set for a workload, or its newest sample if
    it has no full run. Tiny runs are left out. The Queue's benchmark compares models
    on one call, so its loop runs are left out too.
    """
    full: dict[str, dict] = {}
    sampled: dict[str, dict] = {}
    for run in runs:
        if run["set"] != name or run["tiny"] or not _workload(run, mode):
            continue
        (sampled if run.get("sample") else full).setdefault(run["model"], run)
    return {**{m: r for m, r in sampled.items() if m not in full}, **full}


def _security(run: dict) -> int:
    return sum(t["mistake_cost_chf"] == scoring.COST_SECURITY for t in run["tickets"])


def _entry(run: dict) -> dict:
    s = run["summary"]
    assisted = runner.mode_of(run) == "assistant"
    layer = economics.from_automation(s) if assisted else economics.from_summary(s)
    return {
        "mode": runner.mode_of(run),
        "automated_right": s.get("automated_right"),
        "design": runner.design_of(run),
        "investigation": s.get("investigation"),
        "model": run["model"],
        "label": label(run["model"]),
        "source": run["id"],
        "sample": bool(run.get("sample")),
        "serving": run.get("serving") or runner.serving(run["model"]),
        "n": s["n"],
        "net_chf": layer["net_chf"],
        "net_low": layer["net_low"],
        "net_high": layer["net_high"],
        "cost_chf": s["cost_per_ticket_chf"],
        "time_p50_sec": s.get("time_p50_sec"),
        "time_p90_sec": s.get("time_p90_sec"),
        "path_accuracy": s["path_accuracy"],
        "path_margin": s["path_margin"],
        "action_accuracy": s["action_accuracy"],
        "balanced_accuracy": s.get("balanced_accuracy"),
        "mistake_cost_chf": s["mistake_cost_chf"],
        "security_mistakes": _security(run),
        "invalid": s.get("invalid", s["failed"]),
    }


def front(entries: list[dict], axis: str) -> set[str]:
    """The models no other beats: at least as much saved for no more of `axis`, and
    better on one. Entries with no value on the axis can't be placed.
    """
    placed = [e for e in entries if e[axis] is not None]

    def beaten(e: dict) -> bool:
        return any(
            o[axis] <= e[axis]
            and o["net_chf"] >= e["net_chf"]
            and (o[axis] < e[axis] or o["net_chf"] > e["net_chf"])
            for o in placed
        )

    return {e["model"] for e in placed if not beaten(e)}


def table(
    name: str = MAIN_SET, runs: list[dict] | None = None, mode: str = "queue"
) -> dict:
    """Every model's newest run of a set for a workload, and both fronts."""
    newest = newest_runs(name, runner.load_runs() if runs is None else runs, mode)
    entries = [_entry(run) for run in newest.values()]
    by_cost, by_time = front(entries, "cost_chf"), front(entries, "time_p50_sec")
    for e in entries:
        e["front_cost"] = e["model"] in by_cost
        e["front_time"] = e["model"] in by_time
    entries.sort(key=lambda e: e["net_chf"], reverse=True)
    return {"set": name, "entries": entries}


def _models(t: dict) -> list[dict]:
    return t["entries"]


def passes(e: dict, sets: dict[str, dict]) -> bool:
    """Whether a development entry clears the gates every pick must pass: a run on
    the rules set, no security mistake on any set, few unreadable decisions, and a
    home region."""
    found = [
        o
        for name in SETS
        for o in _models(sets[name])
        if o["model"] == e["model"] and not o["sample"]
    ]
    return (
        e["model"] in _names(sets["rules"])
        and all(o["security_mistakes"] == 0 for o in found)
        and e["invalid"] <= INVALID_LIMIT * e["n"]
        and (e["serving"] or {}).get("region") in HOME_REGIONS
    )


def _names(t: dict) -> set[str]:
    return {e["model"] for e in _models(t) if not e["sample"]}


def _unseen_net(e: dict, sets: dict[str, dict]) -> float | None:
    found = [o for o in _models(sets["unseen_dev"]) if o["model"] == e["model"]]
    return found[0]["net_chf"] if found and not found[0]["sample"] else None


def choose(sets: dict[str, dict]) -> dict | None:
    """The model the rule picks, with the best one it was measured against."""
    dev = [e for e in _models(sets[MAIN_SET]) if not e["sample"]]
    if not dev:
        return None
    best = max(dev, key=lambda e: e["net_chf"])
    safe = [
        e
        for e in dev
        if e["front_cost"] and e["net_chf"] >= best["net_low"] and passes(e, sets)
    ]
    if not safe:
        return {"model": None, "label": None, "best": best["model"]}
    pick = min(safe, key=lambda e: (e["cost_chf"] or 0.0, e["time_p50_sec"] or 0.0))
    return {"model": pick["model"], "label": pick["label"], "best": best["model"]}


def choose_assistant(sets: dict[str, dict]) -> dict | None:
    """The model the Assistant's rule picks, with the best one it was measured
    against."""
    dev = [e for e in _models(sets[MAIN_SET]) if not e["sample"]]
    if not dev:
        return None
    best = max(dev, key=lambda e: e["net_chf"])
    fit = [
        e
        for e in dev
        if (e["time_p90_sec"] or 0.0) <= ASSISTANT_P90_SEC
        and (unseen := _unseen_net(e, sets)) is not None
        and unseen >= 0.0
        and passes(e, sets)
    ]
    if not fit:
        return {"model": None, "label": None, "best": best["model"]}
    top = max(fit, key=lambda e: e["net_chf"])
    tied = [e for e in fit if e["net_chf"] >= top["net_low"]]
    pick = min(tied, key=lambda e: e["time_p50_sec"] or 0.0)
    return {"model": pick["model"], "label": pick["label"], "best": best["model"]}


def assistant_view(runs: list[dict]) -> dict:
    """The real-time workload: each model's Assistant runs, ranked by what closing
    tickets with no technician saves."""
    sets = {name: table(name, runs, "assistant") for name in SETS}
    return {
        "sets": sets,
        "rule": ASSISTANT_RULE,
        "p90_limit_sec": ASSISTANT_P90_SEC,
        "chosen": choose_assistant(sets),
    }


def _francs(amount: float) -> str:
    return f"CHF {amount:,.2f}".replace(",", "'")


def _times(a: float, b: float) -> str:
    return f"{a / b:.0f} times" if b else "infinitely"


def insights(sets: dict[str, dict]) -> list[dict]:
    """What the runs show, as questions and one-sentence answers built from them."""
    dev = [e for e in _models(sets[MAIN_SET]) if not e["sample"]]
    if not dev:
        return []
    out = []
    best = max(dev, key=lambda e: e["net_chf"])
    out.append(
        {
            "question": "Which model saves the most?",
            "answer": f"{best['label']}, {_francs(best['net_chf'])} a ticket"
            f" (from {_francs(best['net_low'])} to {_francs(best['net_high'])}),"
            f" on {best['n']} development tickets.",
        }
    )
    priced = [e for e in dev if e["cost_chf"]]
    if len(priced) > 1:
        dear = max(priced, key=lambda e: e["cost_chf"])
        cheap = min(priced, key=lambda e: e["cost_chf"])
        gap = dear["net_chf"] - cheap["net_chf"]
        ratio = _times(dear["cost_chf"], cheap["cost_chf"])
        out.append(
            {
                "question": "Does paying more buy more?",
                "answer": f"{dear['label']} costs {ratio}"
                f" as much as {cheap['label']} per ticket, and saves"
                f" {_francs(abs(gap))} {'more' if gap >= 0 else 'less'}.",
            }
        )
    unseen = _models(sets["unseen_dev"])
    if len(unseen) > 1:
        top = max(unseen, key=lambda e: e["path_accuracy"])
        low = min(unseen, key=lambda e: e["path_accuracy"])
        out.append(
            {
                "question": "Which admits what it doesn't know?",
                "answer": f"On families with no playbook, {top['label']} escalates"
                f" {top['path_accuracy']:.0%} as it should, and {low['label']}"
                f" {low['path_accuracy']:.0%}.",
            }
        )
    labels = {e["model"]: e["label"] for n in SETS for e in _models(sets[n])}
    risky = []
    for model, name in labels.items():
        where = [
            f"{e['security_mistakes']} on {SET_NAMES[n]}"
            for n in SETS
            for e in _models(sets[n])
            if e["model"] == model and e["security_mistakes"]
        ]
        if where:
            risky.append(f"{name} ({', '.join(where)})")
    price = f"CHF {scoring.COST_SECURITY:,}".replace(",", "'")
    out.append(
        {
            "question": "Which ones risk a security mistake?",
            "answer": (
                "These applied a routine fix where a security escalation was"
                f" needed, at {price} each: {'; '.join(risky)}."
                if risky
                else "None, on any set."
            ),
        }
    )
    local = [e for e in dev if (e["serving"] or {}).get("lab") == "local"]
    if local:
        own = max(local, key=lambda e: e["net_chf"])
        out.append(
            {
                "question": "Can it run on our own hardware?",
                "answer": f"{own['label']}, on one PC with no prompt leaving it,"
                f" saves {_francs(own['net_chf'])} a ticket (from"
                f" {_francs(own['net_low'])} to {_francs(own['net_high'])}) against"
                f" {_francs(best['net_chf'])} for {best['label']}, at a median of"
                f" {own['time_p50_sec'] or 0:.1f} s.",
            }
        )
    timed = [e for e in dev if e["time_p50_sec"] is not None]
    if len(timed) > 1:
        fast = min(timed, key=lambda e: e["time_p50_sec"])
        slow = max(timed, key=lambda e: e["time_p50_sec"])
        out.append(
            {
                "question": "How long does a ticket take?",
                "answer": f"From {fast['time_p50_sec']:.1f} s for {fast['label']} to"
                f" {slow['time_p50_sec']:.1f} s for {slow['label']}, at the median.",
            }
        )
    return out


# ── The loop beside one call ─────────────────────────────────────────────────────
def newest_loop_runs(name: str, runs: list[dict]) -> dict[str, dict]:
    """Each model's newest loop run of a set: a full run if it has one, else a sample.
    Tiny runs are left out."""
    full: dict[str, dict] = {}
    sampled: dict[str, dict] = {}
    for run in runs:
        if run["set"] != name or run["tiny"] or runner.design_of(run) != "loop":
            continue
        if runner.mode_of(run) != "queue":
            continue
        (sampled if run.get("sample") else full).setdefault(run["model"], run)
    return {**sampled, **full}


def _covering(looped: dict, runs: list[dict]) -> dict | None:
    """The model's newest one-call run of the set that holds every ticket the loop
    ran. One with the same instructions comes first, so only the design differs;
    then a full run before a sample."""
    ids = {t["id"] for t in looped["tickets"]}
    found = [
        run
        for run in runs
        if run["model"] == looped["model"]
        and run["set"] == looped["set"]
        and not run["tiny"]
        and runner.design_of(run) == "one call"
        and ids <= {t["id"] for t in run["tickets"]}
    ]
    same = looped.get("instructions_version")
    found.sort(
        key=lambda r: (r.get("instructions_version") != same, bool(r.get("sample")))
    )
    return found[0] if found else None


def same_tickets(run: dict, ids: set[str]) -> dict:
    """A saved run cut to the given tickets and summarised again, with no model
    calls, so two runs are compared on exactly the same tickets."""
    rows = [t for t in run["tickets"] if t["id"] in ids]
    return {**run, "summary": scoring.summarize(rows), "tickets": rows}


def loop_pairs(name: str, runs: list[dict]) -> list[dict]:
    """Each model with a loop run of the set, beside its own one call on the same
    tickets."""
    pairs = []
    for model, looped in newest_loop_runs(name, runs).items():
        ids = {t["id"] for t in looped["tickets"]}
        one = _covering(looped, runs)
        if one is None:
            continue
        pairs.append(
            {
                "model": model,
                "label": label(model),
                "n": len(ids),
                "same_instructions": one.get("instructions_version")
                == looped.get("instructions_version"),
                "one_call": _entry(same_tickets(one, ids)),
                "loop": _entry(looped),
            }
        )
    return sorted(pairs, key=lambda p: p["label"])


def loop_verdict(model: str, pairs: dict[str, list[dict]]) -> dict | None:
    """What the loop rule says for one model, with each test it passed or failed."""
    mine = {
        name: next((p for p in found if p["model"] == model), None)
        for name, found in pairs.items()
    }
    dev = mine.get(MAIN_SET)
    if dev is None:
        return None
    loop, one = dev["loop"], dev["one_call"]
    cost = loop["cost_chf"]
    tests = {
        "saves_more": loop["net_low"] > one["net_chf"],
        "safe": mine.get("rules") is not None
        and all(p["loop"]["security_mistakes"] == 0 for p in mine.values() if p),
        "valid": sum(p["loop"]["invalid"] for p in mine.values() if p)
        <= sum(p["one_call"]["invalid"] for p in mine.values() if p),
        "cheap": cost is not None and cost < LOOP_CEILING_CHF,
    }
    return {
        **tests,
        "keep": all(tests.values()),
        "gain_chf": loop["net_chf"] - one["net_chf"],
        "extra_cost_chf": (cost or 0.0) - (one["cost_chf"] or 0.0),
    }


def loop_view(runs: list[dict]) -> dict:
    pairs = {name: loop_pairs(name, runs) for name in SETS}
    models = sorted({p["model"] for found in pairs.values() for p in found})
    return {
        "rule": LOOP_RULE,
        "sets": pairs,
        "verdicts": {m: v for m in models if (v := loop_verdict(m, pairs))},
    }


def view(runs: list[dict] | None = None) -> dict:
    loaded = runner.load_runs() if runs is None else runs
    sets = {name: table(name, loaded) for name in SETS}
    return {
        "loop": loop_view(loaded),
        "assistant": assistant_view(loaded),
        "sets": sets,
        "rule": RULE,
        "chosen": choose(sets),
        "default": {"model": config.model_name(), "label": label(config.model_name())},
        "insights": insights(sets),
        "catch_rate": economics.CATCH_RATE,
    }


router = APIRouter()


@router.get("/api/benchmark", operation_id="read_benchmark")
def read_benchmark() -> dict:
    """Every evaluated model by net saving per ticket, with the Pareto front, the
    model the rule picks, and what the runs show.
    """
    return view()


def _cell(value: float | None, form: str) -> str:
    return "n/a" if value is None else format(value, form)


def main() -> None:
    parser = argparse.ArgumentParser(prog="backend.benchmark", description=__doc__)
    parser.add_argument("--set", choices=SETS, default=MAIN_SET, dest="name")
    args = parser.parse_args()
    result = view()
    print(f"{args.name}: net saving per ticket, best first. * on the cost front\n")
    for e in result["sets"][args.name]["entries"]:
        mark = "*" if e["front_cost"] else " "
        print(
            f"{mark} {e['label'][:30]:30} net CHF {e['net_chf']:6.2f} "
            f"({e['net_low']:.2f} to {e['net_high']:.2f})  "
            f"cost {_cell(e['cost_chf'], '.4f')}  "
            f"p50 {_cell(e['time_p50_sec'], '.1f')} s  "
            f"action {e['action_accuracy']:.0%}  "
            f"balanced {_cell(e['balanced_accuracy'], '.0%')}  "
            f"mistakes CHF {e['mistake_cost_chf']:,}  invalid {e['invalid']}"
        )
    chosen = result["chosen"]
    print(f"\n{RULE}\nPicked: {chosen and chosen['label']}\n")
    for i in result["insights"]:
        print(f"{i['question']} {i['answer']}")


if __name__ == "__main__":
    main()

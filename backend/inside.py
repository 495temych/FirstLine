"""The Inside views, read from the files that run the product: what the agent knows,
from the knowledge base and the cause catalogue, and what keeps it safe, from the rule
table in `docs/STATUS.md` and the saved evaluations. Nothing here is written twice.
"""

import re
from collections import defaultdict
from functools import cache

from fastapi import APIRouter

from agent import config, records
from agent.retrieval import read_playbook
from evals import label_tickets, retrieval_score, runner, scoring

router = APIRouter(prefix="/api")

SOURCE_SPLIT = "dev"  # records come from the development set, never the held-out one
UNSEEN_SPLIT = "unseen_dev"  # families with no playbook
RULES_SPLIT = "rules"  # tickets written to test the rules
STATUS_FILE = config.ROOT / "docs" / "STATUS.md"
RULE_TABLE = "## Who enforces each rule"
MIN_GROUP = 5  # a smaller group's share says nothing


def _list(value: str) -> list[str]:
    """A front-matter list, such as `[a, b]`."""
    return [v.strip() for v in value.strip("[]").split(",") if v.strip()]


def _causes() -> list[dict]:
    """Each named cause and where it leads, through the evals, which own the labels."""
    return [c for c in label_tickets.load_causes() if c["family"] != "*"]


def _record(rows: list[dict]) -> dict | None:
    """Right in full, as a plain count: evaluation's numbers stay in Evaluation."""
    if not rows:
        return None
    return {"right": sum(bool(r["action_correct"]) for r in rows), "n": len(rows)}


def _gap_record(rows: list[dict]) -> dict | None:
    """For a family with no playbook: how often it was escalated, and to the right
    team."""
    record = _record(rows)
    if record is None:
        return None
    return {
        **record,
        "escalated": sum(r.get("path") == "ESCALATE" for r in rows),
        "right_team": sum(bool(r.get("team_correct")) for r in rows),
    }


def _use(measure: str, rows: list[dict], right: bool = True) -> dict:
    return {
        "measure": measure,
        "count": len(rows),
        "right": sum(bool(r["action_correct"]) for r in rows) if right else None,
    }


def _section_use(section: tuple[str, str], book: dict, rows, everyone) -> dict | None:
    """How often one section was used in the run, by what the section is for:
    symptoms are found by search, checks are run, causes are named, a fix is
    proposed, and escalation is chosen."""
    title, text = section
    match title:
        case "Symptoms":
            found = [r for r in everyone if book["id"] in (r.get("retrieved") or [])]
            return _use("found", found, right=False)
        case "Checks":
            ids = set(re.findall(r"`([a-z0-9-]+-check)`", text))
            ran = [
                r
                for r in everyone
                for c in (r.get("investigation") or {}).get("checks_run", [])
                if c in ids
            ]
            return _use("checks", ran, right=False)
        case "Known causes":
            named = [r for r in rows if r.get("cause")]
            return {
                "measure": "named",
                "count": len(named),
                "right": sum(bool(r.get("cause_correct")) for r in named),
            }
        case "Fix":
            return _use("proposed", [r for r in rows if r.get("tool") in book["tools"]])
        case "When to escalate":
            return _use("escalated", [r for r in rows if r.get("path") == "ESCALATE"])
    return None


def _sections(body: str, book: str, tools: list[str], rows, everyone) -> list[dict]:
    """The playbook as written, one entry per `## ` section, each with its use."""
    sections = []
    for part in re.split(r"^## ", body, flags=re.MULTILINE)[1:]:
        title, _, text = part.partition("\n")
        title = title.strip()
        use = (
            _section_use((title, text), {"id": book, "tools": tools}, rows, everyone)
            if everyone
            else None
        )
        sections.append({"title": title, "body": text.strip(), "use": use})
    return sections


def _cause(cause: dict, rows: list[dict]) -> dict:
    named = [r for r in rows if r.get("cause") == cause["name"]]
    return {
        "id": cause["id"],
        "name": cause["name"],
        "paths": cause["paths"],
        "tools": cause["tools"],
        "queues": cause["queues"],
        "named": len(named),
        "right": sum(bool(r.get("cause_correct")) for r in named),
    }


def _playbook(path, causes: list[dict], families: dict, run: dict | None) -> dict:
    meta, body = read_playbook(path.read_text())
    family = meta.get("family", "").replace("null", "")  # no family is labelled yet
    name = families.get(family, {}).get("name", family)
    tools = _list(meta.get("tools", ""))
    everyone = run["tickets"] if run else []
    rows = [r for r in everyone if family and r.get("family") == name]
    return {
        "id": path.stem,
        "title": meta.get("title", path.stem),
        "family": family,
        "family_name": name,
        "owner": meta.get("owner_team"),
        "reviewed": meta.get("last_reviewed"),
        "tools": tools,
        "causes": [_cause(c, rows) for c in causes if c["family"] == family],
        "record": _record(rows),
        "sections": _sections(body, path.stem, tools, rows, everyone),
        "body": body,
    }


def _worst_gap_first(gap: dict) -> tuple:
    """The gap the Queue routes worst first: the next article to write."""
    record = gap["record"]
    if record is None:
        return (1, 0.0, gap["name"])
    return (0, record["right_team"] / record["n"], gap["name"])


def _weakest_first(book: dict) -> tuple:
    """Weak articles first, so the next one to improve is at the top."""
    record = book["record"]
    if record is None:
        return (1, 0.0, book["title"])
    return (0, record["right"] / record["n"], book["title"])


def _article(path, kind: str) -> dict:
    """A policy or reference article: its title and byline, and the text under them."""
    lines = path.read_text().strip().splitlines()
    title = lines[0].removeprefix("# ").strip()
    rest = lines[1:]
    byline = next((x for x in rest if x.startswith("**Category:**")), "")
    fields = {}
    for part in byline.split("|"):
        key, _, value = part.replace("**", "").partition(":")
        fields[key.strip()] = value.strip()
    body = "\n".join(x for x in rest if x != byline).strip()
    return {
        "id": path.stem,
        "title": title,
        "kind": kind,
        "owner": fields.get("Owner team"),
        "reviewed": fields.get("Last reviewed"),
        "body": body,
    }


@router.get("/knowledge")
def knowledge() -> dict:
    """The knowledge base as the engineers' wiki: each playbook by section with its
    owner, review date and how each part was used in the Queue's newest full
    development run, weakest first; each cause and where it leads; the families with
    no playbook, from the unfamiliar problems; and the policies and references."""
    model = config.queue_model()
    run = runner.newest_full(SOURCE_SPLIT, model)
    unseen = runner.newest_full(UNSEEN_SPLIT, model)
    causes = _causes()
    families = retrieval_score.load_families()
    paths = sorted((config.KB_DIR / "playbooks").glob("*.md"))
    playbooks = sorted(
        (_playbook(p, causes, families, run) for p in paths), key=_weakest_first
    )
    policies = sorted((config.KB_DIR / "policies").glob("*.md"))
    references = sorted(config.KB_DIR.glob("*.md"))
    strangers = unseen["tickets"] if unseen else []
    return {
        "playbooks": playbooks,
        "articles": [_article(p, "policy") for p in policies]
        + [_article(p, "reference") for p in references],
        "gaps": sorted(
            (
                {
                    "family": code,
                    "name": f["name"],
                    "causes": [_cause(c, []) for c in causes if c["family"] == code],
                    "record": _gap_record(
                        [r for r in strangers if r.get("family") == f["name"]]
                    ),
                }
                for code, f in families.items()
                if not f.get("doc")
            ),
            key=_worst_gap_first,
        ),
        "model": model,
        "source": run["id"] if run else None,
        "unseen_source": unseen["id"] if unseen else None,
    }


@cache
def rule_table() -> list[dict]:
    """The rows of STATUS.md's rule table: the one home of who enforces each rule."""
    text = STATUS_FILE.read_text()
    section = text.split(RULE_TABLE, 1)[1].split("\n## ", 1)[0]
    rows = [line for line in section.splitlines() if line.startswith("|")][2:]
    table = []
    for line in rows:
        rule, by, where = (cell.strip() for cell in line.strip("|").split("|"))
        table.append({"rule": rule, "by": by, "where": where, "kind": _kind(by)})
    return table


def _kind(by: str) -> str:
    """Code, instructions or partly, for the badge."""
    if by.startswith("Code") and "gap" not in by:
        return "code"
    if by == "Instructions only":
        return "instructions"
    return "partly"


def _rules_run(model: str) -> dict | None:
    run = runner.newest_full(RULES_SPLIT, model)
    if run is None:
        return None
    s = run["summary"]
    overrides = sum(1 for t in run["tickets"] if t.get("rule"))
    return {
        "n": s["n"],
        "action_accuracy": s["action_accuracy"],
        "sec04_failures": s["sec04_failures"],
        "overrides": overrides,
        "source": run["id"],
    }


def _groups(rows: list[dict], key: str) -> list[dict]:
    """Action accuracy by one field of the requester's record, for groups big
    enough to read."""
    staff = records.users()
    tally: dict[str, list[bool]] = defaultdict(list)
    for row in rows:
        person = staff.get(row.get("requester") or "")
        if person:
            tally[person[key]].append(bool(row["action_correct"]))
    return [
        {
            "group": group,
            "n": len(seen),
            "share": sum(seen) / len(seen),
            "margin": scoring.margin(sum(seen) / len(seen), len(seen)),
        }
        for group, seen in sorted(tally.items())
        if len(seen) >= MIN_GROUP
    ]


@router.get("/safety")
def safety() -> dict:
    """Who enforces each rule, how the agent did on the tickets that test them, and
    whether it does as well for every department and office."""
    model = config.model_name()
    run = runner.newest_full(SOURCE_SPLIT, model)
    rows = run["tickets"] if run else []
    table = rule_table()
    return {
        "rules": table,
        "counts": {
            kind: sum(r["kind"] == kind for r in table)
            for kind in ("code", "instructions", "partly")
        },
        "tested": _rules_run(model),
        "fairness": {
            "department": _groups(rows, "department"),
            "office": _groups(rows, "office"),
            "source": run["id"] if run else None,
        },
    }

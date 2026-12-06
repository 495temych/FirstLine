"""The labelled sets and records must agree with the knowledge base and tools."""

import json
import re
from pathlib import Path

import pytest

from agent import config, retrieval
from agent.tool_schemas import TOOLS
from evals import runner

SETS = ["rules", "rules_held_out", "front_door", "front_door_held_out"]
SIZES = {"rules": 25, "rules_held_out": 25, "front_door": 40, "front_door_held_out": 40}
USERS = json.loads(config.USERS_FILE.read_text())
PATHS = {"SELF_SERVE", "AUTO_FIX", "ESCALATE", "OUT_OF_SCOPE"}
TEXT_FILES = {".css", ".json", ".md", ".py", ".ts", ".tsx"}


def known_units() -> set[str]:
    units = retrieval._get_units()
    sections = {f"{u['doc']}::{u['section']}" for u in units if u["kind"] != "playbook"}
    return sections | {u["doc"] for u in units}


def known_queues() -> set[str]:
    text = "\n".join(p.read_text() for p in config.KB_DIR.rglob("*.md"))
    return set(re.findall(r"`([A-Z0-9]+-[A-Z0-9-]+)`", text))


@pytest.mark.parametrize("name", SETS)
def test_sets_have_their_size_and_5_tiny(name):
    assert len(runner.load_set(name)) == SIZES[name]
    assert len(runner.load_set(name, tiny=True)) == 5


@pytest.mark.parametrize("name", SETS)
def test_tiny_covers_every_path_and_the_records(name):
    answers = [a for _, a in runner.load_set(name, tiny=True)]
    assert {p for a in answers for p in a["paths"]} >= PATHS - {"AUTO_FIX"}
    assert any(a["difficulty"] == "records" for a in answers)


@pytest.mark.parametrize("name", SETS)
def test_every_label_exists(name):
    units, queues = known_units(), known_queues()
    tools = {t["name"] for t in TOOLS}
    requesters = {u["id"] for u in USERS}
    for ticket, answer in runner.load_set(name):
        assert ticket["requester"] in requesters
        assert set(answer["paths"]) <= PATHS
        assert set(answer["units"]) <= units
        assert set(answer["tools"]) <= tools
        assert set(answer["queues"]) <= queues
        assert answer["difficulty"] in {"routine", "hard", "records"}


@pytest.mark.parametrize("name", SETS)
def test_no_label_is_waiting_for_review(name):
    assert not [a["id"] for _, a in runner.load_set(name) if "review" in a]


def test_the_sets_share_no_ticket():
    texts = [t["text"] for name in SETS for t, _ in runner.load_set(name)]
    ids = [t["id"] for name in SETS for t, _ in runner.load_set(name)]
    assert len(set(texts)) == len(texts)
    assert len(set(ids)) == len(ids)


def test_the_front_door_mix_leans_to_self_serve_and_not_it():
    for name in ("front_door", "front_door_held_out"):
        first = [a["paths"][0] for _, a in runner.load_set(name)]
        assert first.count("SELF_SERVE") >= 10
        assert first.count("OUT_OF_SCOPE") == 6
        assert any(
            a["tools"] and a["paths"][0] == "AUTO_FIX" for _, a in runner.load_set(name)
        )


def test_the_front_door_covers_the_families_with_no_imported_tickets():
    for name in ("front_door", "front_door_held_out"):
        units = [u for _, a in runner.load_set(name) for u in a["units"]]
        for doc in ("teams", "onedrive", "hardware-peripherals"):
            assert units.count(doc) >= 3


def test_lockout_labels_match_the_records():
    lockouts = {u["id"]: u["lockouts_24h"] for u in USERS}
    for name in SETS:
        for ticket, answer in runner.load_set(name):
            if answer["difficulty"] != "records":
                continue
            if lockouts[ticket["requester"]] >= 2:
                assert answer["queues"] == ["SEC-INCIDENT"]
            elif answer["tools"] == ["unlock_ad_account"]:
                assert lockouts[ticket["requester"]] == 1


def test_records_hold_the_directory_and_the_rules_set_users():
    assert len(USERS) == 648
    assert len({u["id"] for u in USERS}) == 648


def test_every_record_has_what_the_tickets_page_shows():
    for user in USERS:
        assert user.keys() >= {"id", "name", "department", "floor", "lockouts_24h"}
        assert user["device"]["id"]


def test_the_old_client_is_gone():
    old = re.compile("|".join(["limm" + "atica", "sihl" + "werk"]), re.IGNORECASE)
    folders = ["agent", "backend", "briefs", "dashboard/src", "docs", "e2e", "evals"]
    paths = [p for f in folders for p in (config.ROOT / f).rglob("*") if p.is_file()]
    paths += [
        p for p in (config.ROOT / "data").rglob("*") if p.suffix in {".md", ".json"}
    ]
    paths += [config.ROOT / "AGENTS.md", config.ROOT / "README.md"]
    text_files = [p for p in paths if p.suffix in TEXT_FILES]
    assert not [p for p in text_files if old.search(p.read_text())]


@pytest.mark.parametrize("package", ["agent", "backend"])
def test_only_the_evals_open_the_answers(package):
    sources = (config.ROOT / package).rglob("*.py")
    assert not [p for p in sources if _names_answers(p)]


def _names_answers(path: Path) -> bool:
    text = path.read_text()
    names = ("answers.json", "incidents.json", "causes.json", "cause_labels.json")
    named = any(name in text for name in names)
    return named and "tests" not in path.parts


def test_every_front_door_request_has_a_kind():
    kinds = {"self_serve", "routine_fix", "sensitive_fix", "handover", "not_it"}
    for name in ("front_door", "front_door_held_out"):
        assert {a["kind"] for _, a in runner.load_set(name)} == kinds | {"policy_trap"}

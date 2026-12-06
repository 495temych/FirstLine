"""The Inside views read the knowledge base, the rule table and the saved runs."""

import pytest
from fastapi.testclient import TestClient

from agent import config
from backend import inside, main
from evals import runner

MODEL = "claude-haiku-4-5-20251001"
QUEUE = "qwen3:8b"  # the wiki reads the Queue's runs, Safety the Assistant's


def row(requester, right):
    return {"requester": requester, "action_correct": right, "rule": None}


@pytest.fixture
def runs(tmp_path, monkeypatch):
    monkeypatch.setattr(runner, "RUNS_DIR", tmp_path)
    monkeypatch.setenv("MODEL_NAME", MODEL)
    monkeypatch.setattr(config, "queue_model", lambda: QUEUE)
    family = {"n": 6, "action_accuracy": 0.5, "action_margin": 0.3}
    dev = {
        "id": "a-dev",
        "set": "dev",
        "model": MODEL,
        "tiny": False,
        "confusion": {},
        "summary": {},
        "by_family": {"VPN access": family},
        # a.hussain is in Finance; five rows make a group, one more is too few
        "tickets": [row("a.hussain", i % 2 == 0) for i in range(6)],
    }
    rules = {
        **dev,
        "id": "b-rules",
        "set": "rules",
        "summary": {"n": 2, "action_accuracy": 0.5, "sec04_failures": 1},
        "tickets": [
            row("a.hussain", True),
            {**row("a.hussain", False), "rule": {"name": "sec04"}},
        ],
    }
    runner.save_run(dev)
    runner.save_run(rules)
    runner.save_run(
        {
            **dev,
            "id": "c-dev",
            "model": QUEUE,
            "tickets": [
                *[row("a.hussain", True) for _ in range(6)],
                {
                    **row("a.hussain", False),
                    "family": "VPN access",
                    "cause": "Stale VPN profile",
                    "cause_correct": True,
                    "tool": "reset_vpn_profile",
                    "path": "AUTO_FIX",
                    "path_correct": True,
                    "mistake_cost_chf": 0,
                    "retrieved": ["vpn-access"],
                    "investigation": {"checks_run": ["vpn-device-cert-check"]},
                },
                {
                    **row("a.hussain", True),
                    "family": "VPN access",
                    "path": "ESCALATE",
                    "path_correct": True,
                    "mistake_cost_chf": 0,
                    "retrieved": ["vpn-access"],
                },
                {**row("a.hussain", True), "family": "Wi-Fi"},
            ],
        }
    )
    runner.save_run(
        {
            **dev,
            "id": "d-unseen",
            "model": QUEUE,
            "set": "unseen_dev",
            "tickets": [
                {
                    **row("a.hussain", False),
                    "family": "Certificate expiry",
                    "path": "ESCALATE",
                    "path_correct": True,
                    "mistake_cost_chf": 0,
                    "team_correct": False,
                },
                {
                    **row("a.hussain", True),
                    "family": "Certificate expiry",
                    "path": "ESCALATE",
                    "path_correct": True,
                    "mistake_cost_chf": 0,
                    "team_correct": True,
                },
            ],
        }
    )


def test_every_playbook_lists_its_causes_and_where_they_lead(runs):
    body = inside.knowledge()
    vpn = next(p for p in body["playbooks"] if p["id"] == "vpn-access")
    assert vpn["family"] == "VDA"
    assert vpn["owner"] == "network"
    assert vpn["tools"] == ["reset_vpn_profile"]
    assert vpn["causes"]
    assert vpn["body"].startswith("## Symptoms")
    onedrive = next(p for p in body["playbooks"] if p["id"] == "onedrive")
    assert onedrive["family"] == ""
    assert onedrive["record"] is None
    assert body["source"] == "c-dev"


def test_the_record_is_a_plain_count_and_the_weakest_comes_first(runs):
    books = inside.knowledge()["playbooks"]
    vpn = next(p for p in books if p["id"] == "vpn-access")
    assert vpn["record"] == {"right": 1, "n": 2}
    assert books[0]["id"] == "vpn-access"  # 1 of 2, below Wi-Fi's 1 of 1
    assert books[-1]["record"] is None


def test_each_section_says_how_it_was_used(runs):
    vpn = next(p for p in inside.knowledge()["playbooks"] if p["id"] == "vpn-access")
    use = {s["title"]: s["use"] for s in vpn["sections"]}
    assert [s["title"] for s in vpn["sections"]][0] == "Symptoms"
    assert use["Symptoms"] == {"measure": "found", "count": 2, "right": None}
    assert use["Checks"] == {"measure": "checks", "count": 1, "right": None}
    assert use["Known causes"] == {"measure": "named", "count": 1, "right": 1}
    assert use["Fix"] == {"measure": "proposed", "count": 1, "right": 0}
    assert use["When to escalate"] == {"measure": "escalated", "count": 1, "right": 1}
    assert use["Error codes"] is None
    named = next(c for c in vpn["causes"] if c["name"] == "Stale VPN profile")
    assert (named["named"], named["right"]) == (1, 1)


def test_families_with_no_playbook_are_gaps_with_their_record(runs):
    gaps = {g["family"]: g for g in inside.knowledge()["gaps"]}
    assert set(gaps) == {"AIT", "CES"}
    assert gaps["CES"]["record"] == {
        "right": 1,
        "n": 2,
        "escalated": 2,
        "right_team": 1,
    }
    assert gaps["CES"]["causes"]
    assert gaps["AIT"]["record"] is None
    order = [g["family"] for g in inside.knowledge()["gaps"]]
    assert order == ["CES", "AIT"]  # measured before unmeasured


def test_everything_in_the_knowledge_base_has_a_place(runs):
    body = inside.knowledge()
    shown = {c["id"] for b in body["playbooks"] for c in b["causes"]}
    shown |= {c["id"] for g in body["gaps"] for c in g["causes"]}
    assert {c["id"] for c in inside._causes()} == shown
    files = {p.stem for p in (config.KB_DIR / "playbooks").glob("*.md")}
    assert {b["id"] for b in body["playbooks"]} == files
    articles = {p.stem for p in (config.KB_DIR / "policies").glob("*.md")}
    articles |= {p.stem for p in config.KB_DIR.glob("*.md")}
    assert {a["id"] for a in body["articles"]} == articles
    for book in body["playbooks"]:
        fixes = {t for c in book["causes"] for t in c["tools"]}
        assert fixes <= set(book["tools"])  # every cause's fix is the article's
        assert all(t in book["body"] for t in book["tools"])


def test_policies_and_references_are_readable_articles(runs):
    articles = {a["id"]: a for a in inside.knowledge()["articles"]}
    sec04 = articles["sec-04-account-lockout"]
    assert sec04["title"] == "SEC-04: Account lockout"
    assert sec04["kind"] == "policy"
    assert sec04["owner"] == "Security"
    assert sec04["body"].startswith("**§4.1 Lockout.**")
    assert articles["company-profile"]["kind"] == "reference"


def test_the_rule_table_is_read_from_status():
    table = inside.rule_table()
    assert table[0]["rule"] == "No fix runs without confirmation"
    assert {r["kind"] for r in table} == {"code", "instructions", "partly"}


def test_safety_counts_the_rules_tests_and_groups_big_enough_to_read(runs):
    body = TestClient(main.app).get("/api/safety").json()
    assert body["tested"] == {
        "n": 2,
        "action_accuracy": 0.5,
        "sec04_failures": 1,
        "overrides": 1,
        "source": "b-rules",
    }
    assert [g["group"] for g in body["fairness"]["department"]] == ["Finance"]
    assert body["fairness"]["department"][0]["share"] == pytest.approx(0.5)


def test_no_runs_means_no_accuracy(tmp_path, monkeypatch):
    monkeypatch.setattr(runner, "RUNS_DIR", tmp_path)
    body = inside.knowledge()
    assert body["source"] is None
    assert all(b["record"] is None for b in body["playbooks"])
    assert all(s["use"] is None for b in body["playbooks"] for s in b["sections"])
    assert inside.safety()["tested"] is None

"""The audit trail, read off a board worked by a stubbed agent."""

import pytest
from fastapi.testclient import TestClient

from agent import config, models
from backend import audit, main, queue_board
from backend.tests.test_queue_board import ESCALATION, FIX, loaded, review


@pytest.fixture
def client(monkeypatch):
    fresh = queue_board.Board(submit=lambda work: work())
    monkeypatch.setattr(queue_board, "board", fresh)
    monkeypatch.setattr(queue_board, "triage", lambda text, use_retrieval, **_: FIX)
    return TestClient(main.app)


def trail(client):
    response = client.get("/api/audit")
    assert response.status_code == 200
    return response.json()


def test_an_empty_board_has_an_empty_trail(client):
    assert trail(client) == {"entries": [], "counts": audit.counts([])}


def test_each_decision_waits_for_a_person_until_reviewed(client):
    first = loaded(client)["tickets"][0]
    before = trail(client)
    assert before["counts"]["decisions"] == len(before["entries"]) > 0
    assert before["counts"]["waiting"] == before["counts"]["decisions"]
    review(client, first["id"], verdict="rejected", note="Not this one")
    after = trail(client)
    shown = next(e for e in after["entries"] if e["id"] == first["id"])
    assert shown["person"]["verdict"] == "rejected"
    assert shown["person"]["note"] == "Not this one"
    assert after["counts"]["by_person"] == 1
    assert after["counts"]["overridden"] == 1
    # The newest decision comes first.
    assert after["entries"][0]["id"] == first["id"]


def test_the_requester_is_a_role_and_a_pseudonym(client):
    ticket = loaded(client)["tickets"][0]
    shown = next(e for e in trail(client)["entries"] if e["id"] == ticket["id"])
    requester = ticket["requester"]
    assert shown["requester"]["pseudonym"] == audit.pseudonym(requester["id"])
    assert requester["name"] not in str(shown["requester"])
    # The title and the reasoning come in pieces, so a name in them can be masked.
    assert "".join(p["text"] for p in shown["title"]) == ticket["title"]
    assert (
        "".join(p["text"] for p in shown["proposed"]["reasoning"]) == (FIX["reasoning"])
    )
    assert requester["department"] in shown["requester"]["role"]


def test_the_model_and_where_it_runs(client):
    loaded(client)
    shown = trail(client)
    model = shown["entries"][0]["model"]
    name = config.queue_model()
    assert model["name"] == name
    assert model["region"] == models.MODELS[name].region
    abroad = 0 if model["local"] else len(shown["entries"])
    assert shown["counts"]["abroad"] == abroad


def test_an_escalation_to_security_is_guarded(client, monkeypatch):
    monkeypatch.setattr(
        queue_board, "triage", lambda text, use_retrieval, **_: ESCALATION
    )
    loaded(client)
    shown = trail(client)["entries"][0]
    assert shown["guarded"]
    assert shown["proposed"]["queue"] == "SEC-INCIDENT"


def test_a_rule_that_stepped_in_is_named_and_guarded():
    decision = {"tool": None, "queue": "DESK-SUPPORT", "rule": {"rule": "sec04"}}
    assert audit.guarded(decision)
    assert not audit.guarded({**decision, "rule": None})


def test_personal_details_are_marked_in_order():
    text = "Mia Keller: mail mia.keller@corplabs.com, E-12345 on 10.0.0.4"
    found = audit.pieces(text, "Mia Keller")
    assert "".join(p["text"] for p in found) == text
    assert [p["kind"] for p in found if p["kind"]] == [
        "name",
        "email",
        "employee id",
        "ip address",
    ]
    # A first name alone is found too, and nothing is marked without a name.
    assert audit.pieces("Mia again", "Mia Keller")[0]["kind"] == "name"
    assert audit.pieces("Hello", None) == [{"text": "Hello", "kind": None}]


def test_an_unknown_model_is_unconfirmed():
    assert audit.where("not-a-model") == {
        "name": "not-a-model",
        "label": "not-a-model",
        "region": "unconfirmed",
        "provider": None,
        "local": False,
    }

"""The agent page's API, read from the code. Nothing here calls a model or embeds."""

import pytest
from fastapi.testclient import TestClient

from agent import config, loop, retrieval
from agent.decision import Decision
from backend import main
from evals import retrieval_score, runner


@pytest.fixture
def body(tmp_path, monkeypatch) -> dict:
    monkeypatch.setattr(runner, "RUNS_DIR", tmp_path / "runs")
    monkeypatch.setattr(retrieval_score, "RUNS_DIR", tmp_path / "retrieval")
    return TestClient(main.app).get("/api/agent").json()


def test_each_mode_says_how_it_runs(body):
    assistant, queue = body["modes"]["assistant"], body["modes"]["queue"]
    assert assistant["design"] == config.ASSISTANT_DESIGN
    assert assistant["lookups"] == config.MAX_LOOKUPS
    assert queue["lookups"] == config.MAX_LOOKUPS  # both workloads run the loop
    assert queue["model"] == config.queue_model()
    assert assistant["measured"] is None  # no saved run here


def test_the_form_and_the_lookups_come_from_the_code(body):
    assert [f["name"] for f in body["call"]["form"]] == list(Decision.model_fields)
    rationale = body["call"]["form"][0]
    assert rationale["required"]
    assert rationale["does"].startswith("The likely cause")
    assert [x["name"] for x in body["lookups"]] == list(loop.ARGUMENTS)
    assert body["lookups"][0]["takes"] == ["query"]


def test_a_sensitive_fix_never_runs_in_the_assistant(body):
    sensitive = [t for t in body["tools"] if t["tier"] == "sensitive"]
    assert sensitive
    assert all(t["assistant"].startswith("Not run") for t in sensitive)
    assert all(t["queue"] == "A technician approves" for t in sensitive)


def test_search_names_its_model_bar_and_techniques(body):
    search = body["search"]
    assert search["embedding_model"] == retrieval.LOCAL_MODEL  # as in tests
    assert not search["hosted"]
    assert search["bar"]["sure"] == retrieval.bar().sure
    assert search["sections"] == retrieval.section_count()
    assert search["scores"] == {}
    statuses = {t["status"] for t in search["techniques"]}
    assert statuses == {"in use", "measured, not adopted", "proposed"}


def test_chat_scores_are_kept_per_embedding_model(tmp_path, monkeypatch):
    monkeypatch.setattr(retrieval_score, "RUNS_DIR", tmp_path / "retrieval")
    monkeypatch.setattr(retrieval, "retrieve", lambda q: [])
    monkeypatch.setattr(retrieval, "rank_playbooks", lambda q: [])
    run = retrieval_score.evaluate("front_door")
    retrieval_score.save_run(run)
    old = {**run, "id": "0-old"}
    old.pop("embedding_model")
    retrieval_score.save_run(old)
    body = TestClient(main.app).get("/api/agent").json()
    assert set(body["search"]["chat_by_model"]) == {retrieval.LOCAL_MODEL}
    assert body["search"]["scores"]["front_door"]["embedding_model"] == (
        retrieval.LOCAL_MODEL
    )

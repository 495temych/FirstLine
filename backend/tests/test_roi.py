"""The ROI Calculator's inputs: the reader's defaults, what is held fixed, and the
kinds of problem, read from the code and the imported tickets, never from a run."""

import pytest
from fastapi.testclient import TestClient

from backend import main, roi
from evals import retrieval_score, runner, utility


def test_it_reads_no_evaluation(monkeypatch):
    def refuse(*_args, **_kwargs):
        raise AssertionError("the ROI Calculator read a saved run")

    monkeypatch.setattr(runner, "load_runs", refuse)
    monkeypatch.setattr(runner, "newest_full", refuse)
    body = TestClient(main.app).get("/api/roi").json()
    assert body["defaults"]["closed_share"] == pytest.approx(0.2)


def test_an_outcome_saves_what_evaluation_says_it_does():
    minutes = roi.FIXED["minutes"]
    assert minutes["closed"] == utility.MINUTES["closed"]
    assert minutes["handover"] == utility.MINUTES["handover"]
    assert minutes["approved"][0] * utility.TECH_CHF_PER_MIN == utility.ROUTED
    assert roi.DEFAULTS["tech_chf_per_hour"] == utility.TECH_CHF_PER_MIN * 60


def test_every_kind_of_problem_has_a_quadrant_and_a_share():
    families = roi.families()
    assert {f["code"] for f in families} == set(retrieval_score.load_families())
    assert sum(f["share"] for f in families) == pytest.approx(1.0)
    assert {f["quadrant"] for f in families} == {
        "eliminate",
        "automate",
        "simplify",
        "increase",
    }
    shares = [f["share"] for f in families]
    assert shares == sorted(shares, reverse=True)
    certificates = next(f for f in families if f["code"] == "CES")
    assert certificates["quadrant"] == "eliminate"
    assert certificates["why"]

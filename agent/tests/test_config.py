"""Settings and paths."""

import pytest

from agent import config
from agent.graph import initial_state

QUEUE_MODEL = config.queue_model  # the real one: conftest points tests at MODEL_NAME


def test_the_default_model_applies_when_unset(monkeypatch):
    monkeypatch.delenv("MODEL_NAME", raising=False)
    assert config.model_name() == config.DEFAULT_MODEL


def test_a_blank_model_name_counts_as_unset(monkeypatch):
    monkeypatch.setenv("MODEL_NAME", "")
    assert config.model_name() == config.DEFAULT_MODEL


def test_model_name_overrides_the_default(monkeypatch):
    monkeypatch.setenv("MODEL_NAME", "claude-sonnet-5-5")
    assert config.model_name() == "claude-sonnet-5-5"


def test_usage_files_stay_at_the_repo_root():
    assert config.LOG_FILE == config.ROOT / "logs.csv"
    assert (config.ROOT / "pyproject.toml").exists()


def test_cost_uses_the_price_table():
    cost = config.cost_usd("claude-haiku-4-5-20251001", 1_000_000, 1_000_000)
    assert cost == 6.0


def test_a_model_with_no_price_has_no_cost():
    assert config.cost_usd("unpriced", 100, 100) is None


def test_the_design_is_the_loop_unless_set(monkeypatch):
    monkeypatch.delenv("DESIGN", raising=False)
    assert config.design() == "loop"
    monkeypatch.setenv("DESIGN", "one call")
    assert config.design() == "one call"


def test_the_queue_runs_its_own_model(monkeypatch):
    monkeypatch.setenv("MODEL_NAME", "google/gemini-3.1-flash-lite")
    monkeypatch.delenv("QUEUE_MODEL_NAME", raising=False)
    assert QUEUE_MODEL() == config.QUEUE_MODEL
    monkeypatch.setenv("QUEUE_MODEL_NAME", "gemma4:e4b")
    assert QUEUE_MODEL() == "gemma4:e4b"
    monkeypatch.setattr(config, "queue_model", QUEUE_MODEL)
    assert config.model_for("queue") == "gemma4:e4b"
    assert config.model_for("assistant") == "google/gemini-3.1-flash-lite"


def test_an_unknown_design_is_refused(monkeypatch):
    monkeypatch.setenv("DESIGN", "swarm")
    with pytest.raises(ValueError, match="DESIGN must be one of"):
        config.design()


def test_each_run_keeps_its_workloads_model(monkeypatch):
    monkeypatch.setattr(config, "queue_model", lambda: "qwen3:8b")
    assert initial_state("VPN", True, None, "queue")["model"] == "qwen3:8b"
    assert initial_state("VPN", True, None, "assistant")["model"] == config.model_name()

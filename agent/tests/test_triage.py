"""The run_triage entry point."""

from langchain_core.messages import AIMessage
from langgraph.checkpoint.memory import InMemorySaver

from agent import graph, run_triage, triage
from agent.tests.fakes import UNIT, FakeLLM, fix
from agent.triage import follow, triage_steps


def test_run_triage_stops_at_the_first_gate(monkeypatch):
    llm = FakeLLM(fix("reset_vpn_profile", "Reset it.", username="a.b"))
    monkeypatch.setattr(graph, "retrieve", lambda q: [UNIT])
    monkeypatch.setattr(graph, "_get_llm", lambda _: llm)

    result = run_triage("VPN down", use_retrieval=True)

    assert result["path"] == "AUTO_FIX"
    assert result["tool_name"] == "reset_vpn_profile"
    assert result["tool_input"] == {"username": "a.b"}
    assert result["retrieved"] == [UNIT]
    assert result["usage"] == {"input_tokens": 0, "output_tokens": 0, "cost_usd": None}


def test_a_live_view_hears_each_step_and_gets_the_same_decision(monkeypatch):
    monkeypatch.setattr(graph, "retrieve", lambda q: [UNIT])
    monkeypatch.setattr(
        graph, "_get_llm", lambda _: FakeLLM(fix("reset_vpn_profile", "Reset it."))
    )
    heard: list[str] = []
    updates: list[str] = []

    result = follow(
        triage_steps("VPN down", use_retrieval=True),
        heard.append,
        lambda node, update: updates.append(node),
    )

    assert heard[:3] == ["retrieve", "triage", "enforce"]
    assert updates[:3] == heard[:3]
    assert not any(step.startswith("__") for step in heard)
    assert result["path"] == "AUTO_FIX"
    assert result["tool_name"] == "reset_vpn_profile"


def test_usage_comes_from_the_model_reply():
    msg = AIMessage(
        content="",
        usage_metadata={"input_tokens": 12, "output_tokens": 3, "total_tokens": 15},
    )
    assert graph.usage_of(msg) == {
        "input_tokens": 12,
        "output_tokens": 3,
        "cost_usd": None,
    }


def test_usage_keeps_the_cost_the_provider_reports():
    msg = AIMessage(
        content="",
        usage_metadata={"input_tokens": 12, "output_tokens": 3, "total_tokens": 15},
        response_metadata={"token_usage": {"cost": 0.0004}},
    )
    assert graph.usage_of(msg)["cost_usd"] == 0.0004


def test_a_run_reads_its_result_from_the_graph_it_ran_on(monkeypatch):
    """Tickets that start together once built a graph each, and a run read its result
    from another's empty checkpointer."""
    monkeypatch.setattr(graph, "retrieve", lambda q: [UNIT])
    monkeypatch.setattr(
        graph, "_get_llm", lambda _: FakeLLM(fix("reset_vpn_profile", "Reset it."))
    )
    monkeypatch.setattr(triage, "_graph", lambda: graph.build_graph(InMemorySaver()))

    assert run_triage("VPN down", use_retrieval=True)["retrieved"] == [UNIT]

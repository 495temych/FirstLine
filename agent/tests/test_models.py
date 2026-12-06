"""Which client serves each model, and how OpenRouter is told to route it."""

from langchain_anthropic import ChatAnthropic
from langchain_openai import ChatOpenAI

from agent import config, models


def test_claude_goes_to_anthropic():
    assert isinstance(models.chat_model("claude-haiku-4-5-20251001"), ChatAnthropic)


def test_an_unknown_model_is_treated_as_claude():
    assert isinstance(models.chat_model("claude-future"), ChatAnthropic)


def test_openai_models_go_to_openai_at_their_lowest_effort():
    llm = models.chat_model("gpt-5-nano")
    assert isinstance(llm, ChatOpenAI)
    assert llm.openai_api_base is None
    assert llm.reasoning_effort == "minimal"


def test_other_models_go_through_openrouter_pinned_to_one_provider(monkeypatch):
    monkeypatch.setenv("OPENROUTER_API_KEY", "test")
    llm = models.chat_model("mistralai/mistral-small-2603")
    assert isinstance(llm, ChatOpenAI)
    assert llm.openai_api_base == models.OPENROUTER_URL
    provider = (llm.extra_body or {})["provider"]
    assert provider["order"] == ["mistral/eu"]
    assert provider["allow_fallbacks"] is False
    assert provider["require_parameters"] is True
    assert provider["data_collection"] == "deny"


def test_local_models_go_to_the_owners_server_without_thinking(monkeypatch):
    monkeypatch.setenv("LOCAL_LLM_URL", "http://pc.test/v1")
    monkeypatch.setenv("LOCAL_LLM_API_KEY", "test")
    llm = models.chat_model("qwen3:8b")
    assert isinstance(llm, ChatOpenAI)
    assert llm.openai_api_base == "http://pc.test/v1"
    assert llm.reasoning_effort == "none"
    assert models.tool_choice("qwen3:8b", "record") == "auto"


def test_free_variants_skip_the_data_promise_they_cant_keep():
    body = models._openrouter_body(models.MODELS["google/gemma-4-26b-a4b-it:free"])
    assert "data_collection" not in body["provider"]
    assert "order" not in body["provider"]
    assert "reasoning" not in body


def test_openrouter_asks_for_the_lowest_effort_and_the_cost():
    body = models._openrouter_body(models.MODELS["openai/gpt-oss-120b"])
    assert body["reasoning"] == {"effort": "low"}
    assert body["usage"] == {"include": True}


def test_every_model_has_a_price_and_a_region():
    for name, model in models.MODELS.items():
        assert config.PRICES[name] == model.price
        assert model.region
        assert models.price(name) == model.price
    assert models.price("unknown") is None


def test_the_decision_tool_is_forced_unless_no_provider_can():
    assert models.tool_choice("gpt-5-nano", "record") == "record"
    assert models.tool_choice("claude-future", "record") == "record"
    assert models.tool_choice("qwen/qwen3.7-flash", "record") == "auto"


def test_every_model_has_a_name_a_person_would_use():
    assert set(models.LABELS) == set(models.MODELS)
    assert models.label("gpt-6-luna") == "GPT-6 Luna"
    assert models.label("unknown") == "unknown"


def test_the_loop_forces_some_call_where_the_provider_can():
    assert models.any_tool("gpt-5-nano") == "any"
    assert models.any_tool("claude-future") == "any"
    assert models.any_tool("qwen/qwen3.7-flash") == "auto"


def test_a_local_model_works_one_ticket_at_a_time():
    assert models.in_flight("qwen3:8b", 4) == 1
    assert models.in_flight("google/gemini-3.1-flash-lite", 4) == 4
    assert models.in_flight("mistralai/mistral-small-2603", 4) == 1


def test_thinking_runs_the_same_local_model_with_more_room():
    thinking = models.MODELS["qwen3:8b-thinking"]
    assert thinking.served == "qwen3:8b"
    assert thinking.effort is None
    assert thinking.max_tokens > models.MAX_TOKENS
    client = models.chat_model("qwen3:8b-thinking")
    assert getattr(client, "model_name", None) == "qwen3:8b"
    assert all(m.forced is False for m in models.MODELS.values() if m.lab == "local")


def test_a_local_model_has_its_servers_context(monkeypatch):
    monkeypatch.delenv("LOCAL_LLM_CONTEXT", raising=False)
    assert models.context_limit("qwen3:8b") == models.LOCAL_CONTEXT
    monkeypatch.setenv("LOCAL_LLM_CONTEXT", "16384")
    assert models.context_limit("qwen3:8b") == 16384
    assert models.context_limit("gpt-5-nano") is None


def test_haiku_goes_to_anthropics_own_endpoint_without_the_parameter_check():
    body = models._openrouter_body(models.MODELS["claude-haiku-5-5"])
    assert body["provider"]["order"] == ["anthropic"]
    assert body["provider"]["allow_fallbacks"] is False
    assert body["provider"]["require_parameters"] is False
    assert body["provider"]["data_collection"] == "deny"
    unpinned = models.Model("openrouter", (0.1, 0.1), listed=False)
    assert models._openrouter_body(unpinned)["provider"]["require_parameters"]

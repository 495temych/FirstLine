"""The models FirstLine can run on, and the client for each.

Claude goes to Anthropic and OpenAI's own models to OpenAI, each on its own key. Local
models go to an Ollama server the owner runs, at `LOCAL_LLM_URL`. Every other model goes
through OpenRouter, pinned to one provider so a result can be repeated and its data
path is known. Every model gets the same instructions and the
same forced decision tool, at the lowest reasoning effort it offers.
"""

import os
from dataclasses import dataclass
from typing import Any, Literal

from langchain_anthropic import ChatAnthropic
from langchain_core.language_models import BaseChatModel
from langchain_openai import ChatOpenAI
from pydantic import SecretStr

OPENROUTER_URL = "https://openrouter.ai/api/v1"
MAX_TOKENS = 2048
LOCAL_CONTEXT = 4096  # Ollama's default context, prompt and answer together
CONTEXT_MARGIN = 32  # a turn this close to the context may have been cut

Lab = Literal["anthropic", "openai", "openrouter", "local"]


@dataclass(frozen=True)
class Model:
    """One model: who serves it, its price and how it's asked."""

    lab: Lab
    price: tuple[float, float]  # US dollars per million tokens, input and output
    effort: str | None = None  # the lowest reasoning effort it accepts
    provider: str | None = None  # the OpenRouter provider it's pinned to
    region: str = "US"  # where the prompt is processed, or "unconfirmed"
    free: bool = False  # a free variant: smoke tests only, and it may keep prompts
    forced: bool = True  # False where no provider can force the decision tool
    served: str | None = None  # the name its server knows, where ours differs
    max_tokens: int = MAX_TOKENS  # room for the answer, and any thinking before it
    one_at_a_time: bool = False  # its server serves one chat, or limits the rate
    # False where OpenRouter's list of a provider's parameters leaves out one it
    # honours, as with Anthropic's forced tool call. Only for a pinned provider.
    listed: bool = True


def _local(**settings: Any) -> Model:
    """A model on the owner's PC: free, and never forced to call a tool."""
    return Model(
        "local",
        (0.0, 0.0),
        provider="ollama",
        region="local",
        forced=False,
        one_at_a_time=True,
        **settings,
    )


# Prices from each lab's or OpenRouter's list on 2026-11-09.
MODELS: dict[str, Model] = {
    "claude-haiku-4-5-20251001": Model("anthropic", (1.00, 5.00)),
    # Through OpenRouter, on Anthropic's own endpoint, since 25 November 2026.
    "claude-haiku-5-5": Model(
        "openrouter",
        (0.10, 0.50),
        provider="anthropic",
        served="anthropic/claude-haiku-5.5",
        listed=False,
    ),
    "claude-sonnet-5-5": Model("anthropic", (2.00, 10.00)),
    "gpt-6-luna": Model("openai", (0.10, 0.50), effort="none"),
    "gpt-5-nano": Model("openai", (0.05, 0.40), effort="minimal"),
    "gpt-6.1-terra": Model("openai", (1.00, 5.00), effort="none"),
    "openai/gpt-oss-120b": Model(
        "openrouter", (0.037, 0.17), effort="low", provider="deepinfra/bf16"
    ),
    "google/gemini-3.1-flash-lite": Model(
        "openrouter",
        (0.275, 1.65),
        effort="minimal",
        provider="google-vertex/eu",
        region="EU",
    ),
    # Mistral's own endpoint answers 429 to four tickets at once.
    "mistralai/mistral-small-2603": Model(
        "openrouter",
        (0.165, 0.66),
        provider="mistral/eu",
        region="EU",
        one_at_a_time=True,
    ),
    "deepseek/deepseek-v4.1-flash": Model(
        "openrouter", (0.30, 1.20), effort="none", provider="fireworks"
    ),
    "qwen/qwen3.7-flash": Model(
        "openrouter",
        (0.03, 0.13),
        effort="none",
        provider="alibaba",
        region="unconfirmed",
        forced=False,
    ),
    # GLM can't turn reasoning off, so it thinks as little as it allows.
    "z-ai/glm-5.3-flash": Model(
        "openrouter", (0.15, 0.50), effort="minimal", provider="together"
    ),
    # Open-weights big siblings of local models, so size can be compared within a
    # family: Qwen3 8B, Gemma 4 E4B and E2B, and Llama 3.1 8B. Prices on 2026-11-19.
    "qwen/qwen3-235b-a22b-2507": Model(
        "openrouter", (0.09, 0.55), provider="deepinfra/fp8", forced=False
    ),
    "google/gemma-4-26b-a4b-it": Model(
        "openrouter", (0.07, 0.34), provider="deepinfra/fp8"
    ),
    "meta-llama/llama-4-scout": Model(
        "openrouter", (0.15, 0.45), provider="deepinfra/fp8/priority"
    ),
    # On the owner's own PC through Ollama: no per-token bill, and no prompt leaves it.
    # Ollama can't force a tool call, so a model that answers in text has no decision.
    # Each pair answers one question (docs/DECISIONS.md): Qwen3 against Qwen2.5 is a
    # newer generation, against Gemma 4 and Llama another maker, Gemma 4 E4B against
    # E2B a smaller model, Mistral NeMo a European one, gpt-oss a model too big for
    # the GPU, and Qwen3 thinking against not whether thinking first helps.
    "qwen3:8b": _local(effort="none"),
    "qwen3:8b-thinking": _local(served="qwen3:8b", max_tokens=8192),
    "qwen2.5:7b": _local(),
    "gemma4:e4b": _local(),
    "gemma4:e2b": _local(),
    "llama3.1:8b": _local(),
    "mistral-nemo:12b": _local(),
    "gpt-oss:20b": _local(effort="low", max_tokens=8192),
    "nvidia/nemotron-3.5-lightning:free": Model(
        "openrouter", (0.0, 0.0), region="unconfirmed", free=True
    ),
    "google/gemma-4-26b-a4b-it:free": Model(
        "openrouter", (0.0, 0.0), region="unconfirmed", free=True
    ),
}


# What a person calls each model.
LABELS = {
    "claude-haiku-4-5-20251001": "Claude Haiku 4.5",
    "claude-haiku-5-5": "Claude Haiku 5.5",
    "claude-sonnet-5-5": "Claude Sonnet 5.5",
    "gpt-6-luna": "GPT-6 Luna",
    "gpt-5-nano": "GPT-5 nano",
    "gpt-6.1-terra": "GPT-6.1 Terra",
    "openai/gpt-oss-120b": "gpt-oss-120b",
    "google/gemini-3.1-flash-lite": "Gemini 3.1 Flash-Lite",
    "mistralai/mistral-small-2603": "Mistral Small",
    "deepseek/deepseek-v4.1-flash": "DeepSeek V4.1 Flash",
    "qwen/qwen3.7-flash": "Qwen 3.7 Flash",
    "z-ai/glm-5.3-flash": "GLM 5.3 Flash",
    "qwen/qwen3-235b-a22b-2507": "Qwen3 235B",
    "google/gemma-4-26b-a4b-it": "Gemma 4 26B",
    "meta-llama/llama-4-scout": "Llama 4 Scout",
    "qwen3:8b": "Qwen3 8B (local)",
    "qwen3:8b-thinking": "Qwen3 8B, thinking (local)",
    "qwen2.5:7b": "Qwen2.5 7B (local)",
    "gemma4:e4b": "Gemma 4 E4B (local)",
    "gemma4:e2b": "Gemma 4 E2B (local)",
    "llama3.1:8b": "Llama 3.1 8B (local)",
    "mistral-nemo:12b": "Mistral NeMo 12B (local)",
    "gpt-oss:20b": "gpt-oss-20b (local)",
    "nvidia/nemotron-3.5-lightning:free": "Nemotron 3.5 Lightning (free)",
    "google/gemma-4-26b-a4b-it:free": "Gemma 4 26B (free)",
}


def label(name: str) -> str:
    return LABELS.get(name, name)


def _openrouter_body(model: Model) -> dict:
    """OpenRouter's routing: one provider, no fallback, the tool call supported, and
    no provider that keeps prompts. Free variants can't promise that, so they skip it.
    """
    provider: dict = {"require_parameters": model.listed or not model.provider}
    if model.provider:
        provider |= {"order": [model.provider], "allow_fallbacks": False}
    if not model.free:
        provider["data_collection"] = "deny"
    body: dict = {"provider": provider, "usage": {"include": True}}
    if model.effort:
        body["reasoning"] = {"effort": model.effort}
    return body


def chat_model(name: str) -> BaseChatModel:
    """The client for a model. An unknown name is treated as a Claude model.

    max_retries=0: transient errors are retried by the graph's RetryPolicy, not twice
    over by the SDK as well.
    """
    model = MODELS.get(name, Model("anthropic", (0.0, 0.0)))
    settings: dict[str, Any] = {"model": model.served or name, "max_retries": 0}
    if model.lab == "anthropic":
        anthropic_settings: dict[str, Any] = {
            **settings,
            "max_tokens": model.max_tokens,
        }
        return ChatAnthropic(**anthropic_settings)
    settings["max_completion_tokens"] = model.max_tokens
    if model.lab == "openai":
        return ChatOpenAI(**settings, reasoning_effort=model.effort)
    if model.lab == "local":
        return ChatOpenAI(
            **settings,
            base_url=os.environ.get("LOCAL_LLM_URL", ""),
            api_key=SecretStr(os.environ.get("LOCAL_LLM_API_KEY", "")),
            reasoning_effort=model.effort,
        )
    return ChatOpenAI(
        **settings,
        base_url=OPENROUTER_URL,
        api_key=SecretStr(os.environ.get("OPENROUTER_API_KEY", "")),
        extra_body=_openrouter_body(model),
    )


def in_flight(name: str, wanted: int) -> int:
    """How many tickets may run at once on a model. The owner's PC serves one chat at a
    time: send more and they wait inside Ollama, and the wait is timed as the model's.
    Mistral's endpoint limits the rate, and refuses the rest.
    """
    model = MODELS.get(name)
    return 1 if model is not None and model.one_at_a_time else wanted


def context_limit(name: str) -> int | None:
    """The tokens a local model's server holds for one chat, prompt and answer
    together, or None where the provider refuses a prompt too long for it.

    Ollama doesn't refuse one: it drops the start of the prompt without saying so,
    and the model answers a ticket it never saw. `LOCAL_LLM_CONTEXT` is the context
    the owner's server is set to, its default unless raised.
    """
    model = MODELS.get(name)
    if model is None or model.lab != "local":
        return None
    return int(os.environ.get("LOCAL_LLM_CONTEXT") or LOCAL_CONTEXT)


def tool_choice(name: str, tool: str) -> str:
    """Force the decision tool, or only offer it where no provider can force it.
    A model that then answers without it has made an invalid decision.
    """
    model = MODELS.get(name)
    return tool if model is None or model.forced else "auto"


def any_tool(name: str) -> str:
    """Make the model call one of its tools each turn, or only offer them where no
    provider can force a call. A turn with no call then counts as no decision."""
    model = MODELS.get(name)
    return "any" if model is None or model.forced else "auto"


def price(name: str) -> tuple[float, float] | None:
    model = MODELS.get(name)
    return None if model is None else model.price

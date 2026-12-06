"""Keeps tests offline: the model and the encoder raise unless a test stubs them,
nothing is traced, one call runs unless a test asks for the loop, search uses an
in-memory index, and the Queue's record is kept in memory unless a test starts its
own Postgres."""

from typing import NoReturn

import pytest

from agent import config, graph, retrieval
from backend import store


def _no_model_in_tests(*_: object) -> NoReturn:
    raise AssertionError("Tests never call a model. Stub it instead.")


@pytest.fixture(autouse=True)
def no_tracing(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep every test away from Langfuse, whatever keys .env holds."""
    monkeypatch.setenv("LANGFUSE_TRACING", "false")


@pytest.fixture(autouse=True)
def no_qdrant_cloud(monkeypatch: pytest.MonkeyPatch) -> None:
    """Search an in-memory index, whatever Qdrant address .env holds."""
    monkeypatch.delenv("QDRANT_URL", raising=False)


@pytest.fixture(autouse=True)
def no_supabase(monkeypatch: pytest.MonkeyPatch) -> None:
    """Keep the Queue's record in memory, whatever database .env names."""
    monkeypatch.delenv("SUPABASE_DB_URL", raising=False)
    store.shared.cache_clear()


@pytest.fixture(autouse=True)
def local_embeddings(monkeypatch: pytest.MonkeyPatch) -> None:
    """Search on the local embedding model and its bar, whatever .env names."""
    monkeypatch.setenv("EMBEDDING_MODEL", retrieval.LOCAL_MODEL)


@pytest.fixture(autouse=True)
def one_call_on_one_model(monkeypatch: pytest.MonkeyPatch) -> None:
    """Most tests exercise one call, and the Queue on MODEL_NAME, whatever .env says.
    A test of the loop sets DESIGN, and one of the Queue's own model patches it back."""
    monkeypatch.setenv("DESIGN", "one call")
    monkeypatch.setattr(config, "queue_model", config.model_name)


@pytest.fixture(autouse=True)
def no_real_models(monkeypatch: pytest.MonkeyPatch) -> None:
    """Replace the model and the encoder with guards."""
    monkeypatch.setattr(graph, "_get_llm", _no_model_in_tests)
    monkeypatch.setattr(retrieval, "_get_model", _no_model_in_tests)

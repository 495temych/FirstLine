"""Thin wrapper over the LangGraph triage graph.

`run_triage` keeps the pre-LangGraph contract (used by the evals): run the pipeline up
to the first human gate and return the decision as a plain dict. The graph is compiled
with an in-memory checkpointer, so the run simply pauses at any confirm_* /
self_serve_wait interrupt instead of executing anything.
"""

from collections.abc import Callable, Generator
from functools import cache
from threading import Lock
from uuid import uuid4

from langchain_core.runnables import RunnableConfig
from langgraph.checkpoint.memory import InMemorySaver

from agent import records, tracing
from agent.graph import build_graph, initial_state
from agent.rules import Mode

_BUILDING = Lock()


@cache
def _built():
    return build_graph(InMemorySaver())


def _graph():
    """The one graph every run shares. Built under a lock: `cache` alone lets tickets
    that start together each build one, and a run that streams on one graph and reads
    its state from another finds nothing there."""
    with _BUILDING:
        return _built()


def triage_steps(
    query: str,
    use_retrieval: bool,
    requester: str | None = None,
    mode: Mode = "queue",
    ticket_id: str | None = None,
) -> Generator[tuple[str, dict], None, dict]:
    """Run triage up to its first gate, yielding each graph node's name as it
    finishes, so a live view can draw the route as the ticket travels it. The
    generator's return value is the decision, after the rules; `follow` reads it.

    `requester` is an AD username from the staff directory, and with None the model
    sees no record. The Queue and the evaluations run in "queue" mode. `ticket_id`
    names an imported ticket, whose recorded checks the loop design may read.
    Each node comes with its output, such as the loop's steps so far.
    """
    config: RunnableConfig = {
        "configurable": {"thread_id": uuid4().hex},
        "callbacks": tracing.callbacks(),
    }
    record = records.requester(requester)
    state = initial_state(query, use_retrieval, record, mode, ticket_id)
    graph = _graph()  # stream and read the result on the same graph
    for update in graph.stream(state, config, stream_mode="updates"):
        for node in update:
            if not node.startswith("__"):  # such as the gate's __interrupt__
                output = update[node]
                yield node, output if isinstance(output, dict) else {}
    out = graph.get_state(config).values
    return {
        "retrieved": out["retrieved"],
        "use_retrieval": use_retrieval,
        "path": out["path"],
        "reasoning": out["reasoning"],
        "cause": out["cause"],
        "tool_name": out["tool_name"],
        "tool_input": out["tool_input"],
        "usage": out["usage"],
        "response_time_sec": out["response_time_sec"],
        "rule": out["rule"],
        "design": out["design"],
        "steps": out["steps"],
        "stopped": out["stopped"],
        "citations": out.get("citations"),
        "handover": out.get("handover"),
        "requester": requester,
        "query": query,
    }


def follow(
    steps: Generator[tuple[str, dict], None, dict],
    on_step: Callable[[str], None] | None = None,
    on_update: Callable[[str, dict], None] | None = None,
) -> dict:
    """Run `triage_steps` to its end, telling `on_step` each node and `on_update`
    each node with its output, and return the decision."""
    while True:
        try:
            node, output = next(steps)
        except StopIteration as done:
            return done.value
        if on_step is not None:
            on_step(node)
        if on_update is not None:
            on_update(node, output)


def run_triage(
    query: str,
    use_retrieval: bool,
    requester: str | None = None,
    mode: Mode = "queue",
    ticket_id: str | None = None,
) -> dict:
    """Run triage up to its first gate and return the decision, after the rules."""
    return follow(triage_steps(query, use_retrieval, requester, mode, ticket_id))

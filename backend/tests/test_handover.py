"""A ticket the Assistant couldn't close, on the Queue's board for a technician."""

import pytest

from agent import actions
from backend import queue_board
from backend.store import MemoryStore

HANDOVER = {"queue": "NET-VPN", "cause": "Expired certificate", "checks": []}
RUN = {
    "query": "VPN drops every hour\nSince this morning, on the train too.",
    "requester": {"id": "o.lang"},
    "path": "ESCALATE",
    "cause": "Expired certificate",
    "reasoning": "The certificate expired yesterday.",
    "tool_name": "create_escalation_ticket",
    "tool_input": {"queue": "NET-VPN", "summary": "VPN drops.", "priority": "P2-High"},
    "ticket_draft": None,
    "tool_result": {
        "ticket_number": "INC1234567",
        "queue": "NET-VPN",
        "priority": "P2-High",
    },
    "retrieved": [{"doc": "vpn", "section": "Fix", "score": 0.7, "text": "..."}],
    "usage": {"input_tokens": 10, "output_tokens": 5},
    "response_time_sec": 4.2,
    "rule": None,
    "handover": HANDOVER,
}


@pytest.fixture
def board():
    return queue_board.Board(submit=lambda work: work(), store=MemoryStore())


def test_it_waits_for_a_technician_with_the_assistants_decision(board):
    ticket = board.hand_over("INC1234567", RUN)
    assert ticket["origin"] == "assistant"
    assert ticket["state"] == "review"
    assert ticket["title"] == "VPN drops every hour"
    assert ticket["description"] == "Since this morning, on the train too."
    assert ticket["priority"] == "high"
    assert ticket["requester"]["id"] == "o.lang"
    assert ticket["decision"]["queue"] == "NET-VPN"
    assert ticket["decision"]["summary"] == "VPN drops."
    assert ticket["handover"] == HANDOVER
    assert ticket["agent_seconds"] == 4.2


def test_it_arrives_once(board):
    board.hand_over("INC1234567", RUN)
    board.hand_over("INC1234567", RUN)
    assert len(board.view()["tickets"]) == 1


def test_approving_it_confirms_the_team_and_opens_no_second_ticket(board):
    board.hand_over("INC1234567", RUN)
    review = queue_board.Review(verdict="approved", seconds=20)
    closed = board.review("INC1234567", review)
    assert closed["review"]["outcome"]["queue"] == "NET-VPN"
    assert "confirmed" in closed["review"]["outcome"]["detail"]
    key = actions.key_of(
        "INC1234567",
        "create_escalation_ticket",
        {"queue": "NET-VPN", "summary": "VPN drops.", "priority": "P2-High"},
    )
    assert board.store.outcome(key) is None


def test_a_correction_moves_it_and_a_rejection_returns_it(board):
    board.hand_over("INC1", RUN)
    board.hand_over("INC2", RUN)
    moved = board.review(
        "INC1",
        queue_board.Review(verdict="corrected", seconds=9, queue="SEC-INCIDENT"),
    )
    assert moved["review"]["outcome"]["queue"] == "SEC-INCIDENT"
    back = board.review(
        "INC2", queue_board.Review(verdict="rejected", seconds=9, note="Not IT")
    )
    assert back["review"]["outcome"]["detail"] == queue_board.NO_ACTION["rejected"]


def test_it_stays_out_of_the_batchs_figures(board):
    board.hand_over("INC1234567", RUN)
    board.review("INC1234567", queue_board.Review(verdict="approved", seconds=20))
    value = board.view()["value"]
    assert value["reviewed"] == 0
    assert value["approved"] == 0


def test_a_restart_brings_it_back_without_its_handover(board):
    board.hand_over("INC1234567", RUN)
    again = queue_board.Board(submit=lambda work: work())
    again.restore(board.store)
    (ticket,) = again.view()["tickets"]
    before = board.get("INC1234567")
    # The record keeps its own arrival time, a moment after the board's.
    same = {"handover": None, "submitted_at": None}
    assert {**ticket, **same} == {**before, **same}
    assert ticket["origin"] == "assistant"

"""The per-ticket sums the benchmark ranks models by, against hand-worked numbers."""

import pytest

from backend import economics

RATES = {"minutes_by_hand": 15, "chf_per_hour": 60}
SUMMARY = {
    "n": 100,
    "action_accuracy": 0.7,
    "cost_per_ticket_chf": 0.01,
    "mistake_cost_chf": 6000,
}
WRONG_ANSWER = {
    "paths": ["ESCALATE"],
    "tools": [],
    "queues": ["NETWORK"],
}


def test_net_saving_follows_the_business_goal():
    saved = economics.net(0.7, 2, (0.01, 1.0))
    assert saved["minutes_saved"] == pytest.approx(0.7 * 15 - 2)
    assert saved["time_chf"] == pytest.approx(8.5)
    assert saved["net_chf"] == pytest.approx(8.5 - 0.01 - 1.0)


def test_break_even_is_review_time_over_time_by_hand():
    assert economics.break_even(2) == pytest.approx(2 / 15)
    assert economics.break_even(3, 10) == pytest.approx(0.3)


def test_the_catch_rate_needed_to_pay():
    assert economics.catch_needed(8.5, 0.5, 80) == pytest.approx(0.9)
    assert economics.catch_needed(9, 0, 3) == 0.0
    assert economics.catch_needed(1, 0, 0) is None

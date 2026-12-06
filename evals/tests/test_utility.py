import pytest

from evals import utility
from evals.scoring import COST_MINOR, COST_SECURITY, COST_WRONG


def row(path: str, **given) -> dict:
    """A scored decision: right by default, on a fix with a known cause."""
    right = given.get("right", True)
    return {
        "path": path,
        "action_correct": right,
        "path_correct": given.get("path_right", right),
        "mistake_cost_chf": given.get("cost", 0),
        "cause": given.get("cause", "Stale check-in"),
        "expected_paths": list(given.get("expected", ("AUTO_FIX",))),
    }


def test_the_values_are_the_reference_process_in_minutes():
    assert utility.CLOSED == 60
    assert utility.HANDOVER == 20
    assert utility.PROPOSED_FIX == 18


@pytest.mark.parametrize(
    ("scored", "worth"),
    [
        (row("AUTO_FIX"), 60),
        (row("SELF_SERVE"), 60),
        (row("ESCALATE", expected=("ESCALATE",)), 20),
        # A needless handover still fills in the ticket.
        (row("ESCALATE", right=False, path_right=False, cost=COST_WRONG), 20),
        # The team is the Queue's to set.
        (row("ESCALATE", right=False, path_right=True, cost=COST_MINOR), 20),
        # A try that fails costs a few minutes, then the ticket goes on.
        (row("AUTO_FIX", right=False, cost=COST_WRONG), 10),
        (row("AUTO_FIX", right=False, cost=COST_SECURITY), -2000),
        (row("OUT_OF_SCOPE", expected=("OUT_OF_SCOPE",)), 5),
        (row("OUT_OF_SCOPE", right=False, cost=COST_WRONG), -20),
        (row("ESCALATE", right=False, expected=("OUT_OF_SCOPE",)), 0),
        (row("SELF_SERVE", right=False, expected=("OUT_OF_SCOPE",)), -10),
    ],
)
def test_each_assistant_decision_is_worth_its_cell(scored, worth):
    assert utility.utility(scored, "assistant") == worth


@pytest.mark.parametrize(
    ("scored", "worth"),
    [
        (row("AUTO_FIX"), 18),
        (row("ESCALATE", expected=("ESCALATE",)), 5),
        (row("ESCALATE", right=False, path_right=True, cost=COST_MINOR), -3),
        (row("ESCALATE", right=False, path_right=False, cost=COST_WRONG), -2),
        (row("AUTO_FIX", right=False, cost=COST_WRONG), -4),
        (row("AUTO_FIX", right=False, cost=COST_SECURITY), -202),
    ],
)
def test_each_queue_proposal_is_worth_its_cell_after_review(scored, worth):
    assert utility.utility(scored, "queue") == pytest.approx(worth)


def test_each_bar_is_where_trying_breaks_even():
    for workload in ("assistant", "queue"):
        b = utility.bars(workload)
        p = b["bar"]
        assert p * b["gain"] + (1 - p) * b["fail"] == pytest.approx(b["safe"])
    assert utility.bars("assistant")["bar"] == pytest.approx(0.2)
    assert utility.bars("assistant")["security_bar"] > 0.98
    assert utility.bars("queue")["bar"] == pytest.approx(9 / 22)


def test_a_cause_clears_only_with_a_long_good_record():
    assert utility.clears({"right": 3, "n": 5})
    assert not utility.clears({"right": 4, "n": 4})  # too short to stand on
    assert not utility.clears({"right": 1, "n": 5})  # 20% is not above the bar
    assert not utility.clears({"right": 2, "n": 5}, "queue")
    assert not utility.clears(None)


def test_the_queue_sees_only_what_the_assistant_hands_over():
    tickets = [
        row("ESCALATE", expected=("ESCALATE",)),
        row("SELF_SERVE", expected=("SELF_SERVE", "ESCALATE")),
        row("SELF_SERVE", expected=("SELF_SERVE",)),
        row("OUT_OF_SCOPE", expected=("OUT_OF_SCOPE",)),
    ]
    for t in tickets:
        t.update(family="F", expected_path=t["expected_paths"][0], error=None)
        t.update(cost_usd=None, time_sec=1.0, retrieval_correct=True)
        t.update(team_correct=None, sec04_failure=False)
    run = {"tickets": tickets, "summary": {"n": 4, "kept": "yes"}}
    seen = utility.as_queue_sees(run)
    assert len(seen["tickets"]) == 2
    assert seen["summary"]["n"] == 2
    assert seen["summary"]["kept"] == "yes"
    assert seen["sliced_from"] == 4
    assert utility.as_queue_sees({"tickets": tickets[:1], "summary": {}})["tickets"]


def test_the_ceiling_is_the_best_path_the_label_accepts():
    either = row("ESCALATE", expected=("SELF_SERVE", "ESCALATE"))
    assert utility.best(either, "assistant") == 60
    assert utility.best(row("ESCALATE", expected=("ESCALATE",)), "queue") == 5


def test_a_sensitive_fix_cant_close_in_the_assistant():
    spooler = {
        **row("ESCALATE", expected=("AUTO_FIX", "ESCALATE")),
        "expected_tools": ["restart_print_spooler"],
    }
    assert utility.best(spooler, "assistant") == 20
    assert utility.best(spooler, "queue") == 18


@pytest.mark.parametrize(
    ("scored", "saved"),
    [
        (row("AUTO_FIX"), (35, 20)),
        (row("ESCALATE", expected=("ESCALATE",)), (15, 4)),
        (row("AUTO_FIX", right=False, cost=COST_WRONG), (15, -4)),
        (row("SELF_SERVE", right=False, expected=("OUT_OF_SCOPE",)), (0, -8)),
        (row("OUT_OF_SCOPE", expected=("OUT_OF_SCOPE",)), (0, 4)),
        (row("OUT_OF_SCOPE", right=False, cost=COST_WRONG), (0, -16)),
        # A possible compromise is an incident, not minutes.
        (row("AUTO_FIX", right=False, cost=COST_SECURITY), None),
    ],
)
def test_each_assistant_decision_saves_its_minutes(scored, saved):
    assert utility.minutes_saved(scored) == saved

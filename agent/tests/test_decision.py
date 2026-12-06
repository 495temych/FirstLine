"""The decision format: what it records, and what happens when it can't be used."""

from agent.decision import DECISION_TOOL, Decision, read_decision, tool_guide


def arguments(path, **fields):
    return {"rationale": "Why.", "cause": "Stale VPN profile", "path": path, **fields}


def test_the_rationale_comes_first():
    assert next(iter(Decision.model_fields)) == "rationale"
    assert next(iter(DECISION_TOOL["input_schema"]["properties"])) == "rationale"


def test_a_fix_keeps_its_tool_and_values():
    state = read_decision(
        arguments("AUTO_FIX", tool="reset_vpn_profile", tool_input={"username": "a.b"})
    )
    assert state["path"] == "AUTO_FIX"
    assert state["tool_name"] == "reset_vpn_profile"
    assert state["tool_input"] == {"username": "a.b"}
    assert state["cause"] == "Stale VPN profile"


def test_a_fix_with_an_unknown_tool_goes_to_a_person():
    state = read_decision(arguments("AUTO_FIX", tool="format_disk"))
    assert state["path"] == "ESCALATE"
    assert state["tool_name"] == "create_escalation_ticket"
    assert state["tool_input"]["queue"] == "DESK-SUPPORT"


def test_a_fix_can_never_be_the_escalation_tool():
    state = read_decision(arguments("AUTO_FIX", tool="create_escalation_ticket"))
    assert state["path"] == "ESCALATE"
    assert state["tool_input"]["queue"] == "DESK-SUPPORT"


def test_an_escalation_becomes_a_ticket():
    state = read_decision(
        arguments(
            "ESCALATE", queue="SEC-INCIDENT", summary="Repeats", priority="P2-High"
        )
    )
    assert state["tool_name"] == "create_escalation_ticket"
    assert state["tool_input"] == {
        "queue": "SEC-INCIDENT",
        "summary": "Repeats",
        "priority": "P2-High",
    }


def test_an_unknown_queue_goes_to_desktop_support():
    state = read_decision(arguments("ESCALATE", queue="MADE-UP"))
    assert state["tool_input"]["queue"] == "DESK-SUPPORT"
    assert state["tool_input"]["summary"] == "Why."


def test_steps_follow_the_rationale():
    state = read_decision(arguments("SELF_SERVE", steps=["One.", "Two."]))
    assert state["reasoning"] == "Why.\n\n1. One.\n2. Two."
    assert state["tool_name"] is None


def test_out_of_scope_has_no_tool():
    state = read_decision(arguments("OUT_OF_SCOPE", tool="reset_vpn_profile"))
    assert state["path"] == "OUT_OF_SCOPE"
    assert state["tool_name"] is None
    assert state["tool_input"] is None


def test_a_missing_or_broken_decision_goes_to_a_person():
    for broken in (None, {"path": "PANIC"}):
        state = read_decision(broken)
        assert state["path"] == "ESCALATE"
        assert "couldn't be read" in state["reasoning"]


def test_the_guide_lists_fixes_and_not_the_ticket_tool():
    guide = tool_guide()
    assert "reset_vpn_profile(username)" in guide
    assert "create_escalation_ticket" not in guide


def test_a_priority_is_read_however_its_spelled():
    for spelled, meant in [
        ("High", "P2-High"),
        ("P1", "P1-Critical"),
        ("medium", "P3-Normal"),
        ("p2-high", "P2-High"),
        ("", "P3-Normal"),
        ("whenever", "P3-Normal"),
    ]:
        state = read_decision(
            arguments("ESCALATE", queue="IAM-ACCESS", priority=spelled)
        )
        assert state["tool_input"]["priority"] == meant


def test_a_null_field_is_one_left_out():
    state = read_decision(
        arguments(
            "ESCALATE", queue="IAM-ACCESS", steps=None, tool_input=None, tool=None
        )
    )
    assert state["path"] == "ESCALATE"
    assert state["tool_input"]["queue"] == "IAM-ACCESS"


def test_values_written_as_text_are_read():
    fix = read_decision(
        arguments("AUTO_FIX", tool="reset_vpn_profile", tool_input='{"username": "a"}')
    )
    assert fix["tool_input"] == {"username": "a"}
    steps = read_decision(arguments("SELF_SERVE", steps="Restart the laptop."))
    assert steps["reasoning"] == "Why.\n\n1. Restart the laptop."


def test_a_decision_with_a_path_but_no_reasons_still_says_what_to_do():
    state = read_decision({"path": "AUTO_FIX", "tool": "reset_vpn_profile"})
    assert state["tool_name"] == "reset_vpn_profile"
    assert state["cause"] == "Unknown"


def test_a_decision_with_no_path_stays_unreadable():
    for broken in ({}, {"rationale": "Why.", "cause": "X"}, {"path": None}):
        assert "couldn't be read" in read_decision(broken)["reasoning"]

"""What a decision is worth per ticket, in CHF, for the benchmark: the sums of
`docs/BUSINESS_GOAL.md` that rank models.

In the Assistant a ticket it closes with no technician saves the whole first pass,
and a handover saves the checks the agent already ran:

    minutes saved = automated × minutes by hand + escalated × handover minutes
    net saving    = minutes saved × rate per minute − model cost − cost of mistakes

In the Queue a technician reviews every decision, so a wrong one costs money only
when the technician misses it:

    minutes saved = share approved × minutes by hand − minutes to review

The ROI Calculator, which a reader fills in with their own desk, is `backend/roi.py`.
"""

from evals import scoring

MINUTES_BY_HAND = 15  # a first pass by hand, assumed: the records have no times
REVIEW_MINUTES = 2  # reviewing one decision, assumed until reviews are measured
CATCH_RATE = 0.9  # wrong decisions a technician catches in review, assumed
# When the Assistant can't close a ticket, the ticket arrives with the checks it
# already ran: account state, device, recent incidents. A technician skips those.
HANDOVER_MINUTES = 5  # assumed
# In the Assistant a fix or self-serve step that doesn't work falls back to the same
# ticket, so it costs the requester's time, about 10 minutes, not a technician's 2
# hours. Assumed. A security mistake keeps its full price.
FAILED_ATTEMPT_CHF = 10
BY_HAND_TOP = 30  # the longest first pass by hand the Queue's chart draws
CHF_PER_HOUR = 60
TICKETS_PER_YEAR = 1500  # 745 tickets in six months, in the dataset


def net(
    share: float,
    review_minutes: float,
    costs: tuple[float, float],
    minutes_by_hand: float = MINUTES_BY_HAND,
    chf_per_hour: float = CHF_PER_HOUR,
) -> dict:
    """Net saving per ticket, from the share approved unchanged. `costs` is the
    model cost and the mistakes' cost per ticket, in CHF.
    """
    model_chf, mistakes_chf = costs
    minutes_saved = share * minutes_by_hand - review_minutes
    time_chf = minutes_saved * chf_per_hour / 60
    return {
        "minutes_saved": minutes_saved,
        "time_chf": time_chf,
        "net_chf": time_chf - model_chf - mistakes_chf,
    }


def break_even(
    review_minutes: float, minutes_by_hand: float = MINUTES_BY_HAND
) -> float:
    """The share approved unchanged at which review time and saved time are equal."""
    return review_minutes / minutes_by_hand


def catch_needed(time_chf: float, model_chf: float, bill_chf: float) -> float | None:
    """The share of wrong decisions technicians must catch for the saving to stay
    above zero. Above 1, even catching every one doesn't pay. None with no mistakes.
    """
    if bill_chf == 0:
        return None
    return max(1 - (time_chf - model_chf) / bill_chf, 0.0)


def _layer(counted: dict, rates: dict) -> dict:
    """One way of counting, with the saving at either end of the share's margin.

    `counted` has the share approved unchanged and its n, review minutes, model
    cost, the bill if no mistake were caught, and the share technicians catch.
    """
    share, n, review = counted["share"], counted["n"], counted["review_minutes"]
    missed = (1 - counted["catch_rate"]) * counted["bill_chf"]
    costs = (counted["model_chf"], missed)
    spread = scoring.margin(share, n)
    low, high = max(share - spread, 0.0), min(share + spread, 1.0)
    saved = net(share, review, costs, **rates)
    return {
        **counted,
        "share_margin": spread,
        "mistakes_chf": missed,
        "break_even": break_even(review, rates["minutes_by_hand"]),
        "catch_needed": catch_needed(
            saved["time_chf"], counted["model_chf"], counted["bill_chf"]
        ),
        **saved,
        "net_low": net(low, review, costs, **rates)["net_chf"],
        "net_high": net(high, review, costs, **rates)["net_chf"],
        "per_year_chf": saved["net_chf"] * TICKETS_PER_YEAR,
        # Net saving is a straight line in the share caught, so its two ends draw it.
        "net_none_caught": saved["time_chf"]
        - counted["model_chf"]
        - counted["bill_chf"],
        "net_all_caught": saved["time_chf"] - counted["model_chf"],
        # And a straight line in the minutes by hand: its ends draw the Queue's chart.
        "net_by_hand_ends": [
            net(share, review, costs, by_hand, rates["chf_per_hour"])["net_chf"]
            for by_hand in (0.0, BY_HAND_TOP)
        ],
    }


def from_summary(
    s: dict,
    catch_rate: float = CATCH_RATE,
    minutes_by_hand: float = MINUTES_BY_HAND,
    chf_per_hour: float = CHF_PER_HOUR,
    review: float = REVIEW_MINUTES,
) -> dict:
    """Net saving per ticket from an evaluation's summary. `review` is the minutes
    a review takes.
    """
    counted = {
        "share": s["action_accuracy"],
        "n": s["n"],
        "review_minutes": review,
        "model_chf": s.get("cost_per_ticket_chf") or 0.0,
        "bill_chf": s["mistake_cost_chf"] / s["n"],
        "catch_rate": catch_rate,
    }
    rates = {"minutes_by_hand": minutes_by_hand, "chf_per_hour": chf_per_hour}
    return _layer(counted, rates)


def automation(
    rate: float,
    escalated: float,
    costs: tuple[float, float],
    minutes: tuple[float, float],
    chf_per_hour: float = CHF_PER_HOUR,
) -> dict:
    """Net saving per ticket in the Assistant, from the share closed with no
    technician. `costs` is the model cost and the mistakes' cost per ticket, and
    `minutes` the first pass by hand and what a handover saves."""
    model_chf, bill_chf = costs
    by_hand, handover = minutes
    minutes_saved = rate * by_hand + escalated * handover
    time_chf = minutes_saved * chf_per_hour / 60
    return {
        "minutes_saved": minutes_saved,
        "time_chf": time_chf,
        "net_chf": time_chf - model_chf - bill_chf,
    }


def automation_needed(
    escalated: float,
    costs: tuple[float, float],
    minutes: tuple[float, float],
    chf_per_hour: float = CHF_PER_HOUR,
) -> float:
    """The share closed with no technician at which the Assistant breaks even."""
    by_hand, handover = minutes
    owed = sum(costs) * 60 / chf_per_hour - escalated * handover
    return max(owed / by_hand, 0.0)


def from_automation(
    s: dict,
    rate: float | None = None,
    minutes: tuple[float, float] = (MINUTES_BY_HAND, HANDOVER_MINUTES),
    chf_per_hour: float = CHF_PER_HOUR,
) -> dict:
    """Net saving per ticket from an Assistant run's summary, at its measured
    automation rate or the one given."""
    n = s["n"]
    measured = s.get("automated_right", 0.0)
    share = measured if rate is None else rate
    # An escalated ticket reaches a technician, who catches most mistakes on it, as
    # in the Queue. One closed with no technician has nobody to catch its mistake.
    unseen = s.get("mistakes_unseen_chf", s["mistake_cost_chf"])
    seen = s["mistake_cost_chf"] - unseen
    failed = s.get("failed_attempts", 0)
    unseen += failed * FAILED_ATTEMPT_CHF - s.get("failed_attempts_chf", 0)
    bill = (unseen + (1 - CATCH_RATE) * seen) / n
    costs = (s.get("cost_per_ticket_chf") or 0.0, bill)
    escalated = s.get("escalated", 0.0)
    spread = scoring.margin(share, n)

    def at(x: float) -> float:
        return automation(x, escalated, costs, minutes, chf_per_hour)["net_chf"]

    saved = automation(share, escalated, costs, minutes, chf_per_hour)
    return {
        **saved,
        "n": n,
        "automation_rate": share,
        "measured": measured,
        "margin": spread,
        "escalated": escalated,
        "model_chf": costs[0],
        "mistakes_chf": costs[1],
        "net_low": at(max(share - spread, 0.0)),
        "net_high": at(min(share + spread, 1.0)),
        # Net saving is a straight line in the rate, so its two ends draw it.
        "net_none": at(0.0),
        "net_all": at(1.0),
        "needed": automation_needed(escalated, costs, minutes, chf_per_hour),
        "per_year_chf": saved["net_chf"] * TICKETS_PER_YEAR,
    }

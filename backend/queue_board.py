"""The Queue: a batch from the service desk, triaged by the agent, decided by a person.

Tickets come from a simulated service desk: the development tickets, so held-out
tickets never appear. The desk hands them out like a real morning's mix, the oldest of
each kind of request in turn. The agent works each one with the same call the
Scoreboard measures, and only proposes. Nothing runs until a technician approves.

A ticket the Assistant couldn't close arrives here too, once the employee confirms it:
it carries the Assistant's decision and handover, and waits for the same review.

Every step is saved in Supabase as it happens, through `backend/store.py`, and the
board reads it back when the backend starts. Tickets left unfinished go back to the
agent then, and a ticket with a decision is never triaged again.
"""

import json
import os
import time
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from functools import cache
from itertools import chain, zip_longest
from threading import Lock
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from agent import actions, config, tracing
from agent.decision import DEFAULT_PRIORITY
from agent.models import in_flight
from agent.retrieval import bar
from agent.tool_schemas import ESCALATION_TOOL, QUEUES
from agent.triage import follow, triage_steps
from backend.store import REVIEWER, Arrival, MemoryStore, Proposal, Saved, Store
from evals import retrieval_score, runner, scoring, utility
from evals.import_tickets import family_of

SOURCE_SPLIT = "dev"  # the service desk's tickets, never the held-out ones
BATCH_SIZE = 8
BATCH_CAP_CHF = 0.25  # a batch estimated above this is refused before it starts
WORKERS = 2
PRIORITIES = ("critical", "high", "medium", "low")
STATES = ("queued", "working", "review", "closed", "failed")
# docs/BUSINESS_GOAL.md's assumptions, until a client's own numbers replace them.
HIDDEN_STEPS = ("__start__", "route_")  # LangGraph's plumbing, not the agent's work
UNFINISHED = ("queued", "working")
DECISION_FIELDS = (
    "path",
    "cause",
    "reasoning",
    "tool",
    "tool_input",
    "queue",
    "priority",
    "summary",
    "retrieved",
    "rule",
    "model",
)

Submit = Callable[[Callable[[], None]], object]
# The batch note that marks a ticket the Assistant opened, not one from the desk.
FROM_ASSISTANT = "assistant"
# The Assistant's priorities, as the desk names them.
DESK_PRIORITY = {"P1-Critical": "critical", "P2-High": "high", "P3-Normal": "medium"}


class Review(BaseModel):
    verdict: Literal["approved", "corrected", "rejected"]
    seconds: int = Field(ge=0, description="How long the technician took to decide.")
    queue: str | None = None
    note: Annotated[str, StringConstraints(strip_whitespace=True)] = ""


@cache
def staff() -> dict[str, dict]:
    """Staff records by username: name, department and device."""
    return {u["id"]: u for u in json.loads(config.USERS_FILE.read_text())}


def dispatch_order(ticket: dict) -> tuple[int, str]:
    """Most urgent first, then oldest."""
    priority = ticket["priority"]
    rank = PRIORITIES.index(priority) if priority in PRIORITIES else len(PRIORITIES)
    return rank, ticket["submitted_at"]


def card(ticket: dict, user: dict, batch: str) -> dict:
    """A ticket as the board shows it, before the agent has seen it."""
    device = user.get("device", {})
    return {
        "id": ticket["id"],
        "batch": batch,
        "title": ticket["title"],
        "description": ticket["description"],
        "priority": ticket["priority"],
        "sla_plan": ticket["sla_plan"],
        "submitted_at": ticket["submitted_at"],
        "applications": ticket["applications"],
        "requester": {
            "id": ticket["requester"],
            "name": user.get("name", ticket["requester"]),
            "department": user.get("department"),
            "office": user.get("office"),
            "device": device.get("id"),
        },
        "origin": "desk",
        # What the Assistant handed over, for a ticket it opened.
        "handover": None,
        "state": "queued",
        # The graph's steps this ticket has finished, as it travels them.
        "steps": [],
        # The loop's calls, as the agent makes them, for the live route and its
        # replay. Kept in memory only, so a restart drops them.
        "calls": [],
        "decision": None,
        "agent_seconds": None,
        "cost_chf": None,
        "trace_id": None,
        "trace_url": None,
        "review": None,
        "error": None,
    }


def now() -> str:
    return datetime.now(UTC).isoformat()


def handed_over(record: dict, user: dict, priority: str | None) -> dict:
    """A ticket the Assistant opened, as the board shows it: the employee's words,
    waiting for a technician to check where the Assistant sent it. `record` has its
    id, batch, text, requester and when it arrived."""
    title, _, rest = record["text"].partition("\n")
    ticket = {
        "id": record["id"],
        "title": title[:80],
        "description": rest.strip() or record["text"],
        "priority": DESK_PRIORITY.get(priority or "", "medium"),
        "sla_plan": "Opened in the Assistant",
        "submitted_at": record["arrived_at"],
        "applications": [],
        "requester": record["requester"],
    }
    return {**card(ticket, user, record["batch"]), "origin": FROM_ASSISTANT}


def from_assistant(values: dict) -> Proposal:
    """An Assistant run that ended in a ticket, as a decision for the Queue: where it
    sent the ticket, with the diagnosis behind it. A declined fix or self-serve steps
    that didn't work end in a ticket too, so the path is always an escalation."""
    sent = values.get("ticket_draft") or values.get("tool_input") or {}
    result = values["tool_result"] or {}
    proposal = proposal_of(values, values["response_time_sec"] or 0, None)
    return {
        **proposal,
        "path": "ESCALATE",
        "tool": None,
        "tool_input": None,
        "queue": result.get("queue") or sent.get("queue"),
        "priority": result.get("priority") or sent.get("priority"),
        "summary": sent.get("summary"),
    }


def decision_of(result: dict) -> dict:
    """The agent's proposal, in the fields a technician reads."""
    escalating = result["path"] == "ESCALATE"
    ticket = (result["tool_input"] or {}) if escalating else {}
    return {
        "path": result["path"],
        "cause": result["cause"],
        "reasoning": result["reasoning"],
        "tool": None if escalating else result["tool_name"],
        "tool_input": None if escalating else result["tool_input"],
        "queue": ticket.get("queue"),
        "priority": ticket.get("priority"),
        "summary": ticket.get("summary"),
        "retrieved": [
            {"doc": u["doc"], "section": u["section"], "score": u["score"]}
            for u in result["retrieved"]
        ],
    }


def cost_usd(usage: dict | None) -> float | None:
    usage = usage or {}
    return config.cost_usd(
        config.queue_model(),
        usage.get("input_tokens", 0),
        usage.get("output_tokens", 0),
    )


def proposal_of(result: dict, seconds: float, trace_id: str | None) -> Proposal:
    """The decision as the record keeps it, with what it took to make it."""
    decision = decision_of(result)
    return {
        "path": decision["path"],
        "cause": decision["cause"],
        "reasoning": decision["reasoning"],
        "tool": decision["tool"],
        "tool_input": decision["tool_input"],
        "queue": decision["queue"],
        "priority": decision["priority"],
        "summary": decision["summary"],
        "retrieved": decision["retrieved"],
        "model": config.queue_model(),
        "version": runner.version(),
        "trace_id": trace_id,
        "cost_usd": cost_usd(result["usage"]),
        "latency_ms": round(seconds * 1000),
        "rule": result["rule"],
    }


@cache
def track_records(model: str) -> tuple[dict[str, dict], str | None]:
    """How often the agent was right when it named each cause, on the newest full
    development run of this model in the Queue's mode: a record it earned, not a
    confidence it reports."""
    run = runner.newest_full(SOURCE_SPLIT, model)
    if run is None:
        return {}, None
    records: dict[str, dict] = {}
    for row in run["tickets"]:
        if not row.get("cause"):
            continue
        seen = records.setdefault(row["cause"], {"right": 0, "n": 0})
        seen["n"] += 1
        seen["right"] += bool(row["action_correct"])
    return records, run["id"]


def track_record(cause: str | None, path: str | None = None) -> dict | None:
    """The agent's record when it named this cause before, with the run it's from.
    For a fix or self-serve steps, it says whether the record clears the bar to
    automate that the utility matrix sets (`evals/utility.py`)."""
    records, source = track_records(config.queue_model())
    found = records.get(cause) if cause else None
    if not found:
        return None
    automated = path in scoring.AUTOMATED
    return {
        **found,
        "source": source,
        "bar": utility.bars("queue")["bar"] if automated else None,
        "clears": utility.clears(found, "queue") if automated else None,
    }


def decided(proposal: Proposal) -> dict:
    """What a decision adds to a ticket on the board."""
    usd = proposal["cost_usd"]
    trace_id = proposal["trace_id"]
    latency = proposal["latency_ms"]
    return {
        "decision": {
            **{field: proposal.get(field) for field in DECISION_FIELDS},
            "track": track_record(proposal["cause"], proposal["path"]),
        },
        "agent_seconds": None if latency is None else round(latency / 1000, 1),
        "cost_chf": None if usd is None else usd * scoring.USD_TO_CHF,
        "trace_id": trace_id,
        "trace_url": tracing.trace_url(trace_id) if trace_id else None,
    }


def restored(record: Saved, shown: dict) -> dict:
    """A ticket on the board again, as the record left it. `shown` is its card."""
    unfinished = record["state"] in UNFINISHED
    shown["state"] = "queued" if unfinished else record["state"]
    shown["error"] = record["error"]
    if record["decision"]:
        shown.update(decided(record["decision"]))
    review = record["review"]
    if review:
        shown["review"] = {
            "verdict": review["verdict"],
            "seconds": review["seconds"],
            "queue": review["queue"],
            "note": review["note"],
            "outcome": record["outcome"] or {},
            "at": record["reviewed_at"],
        }
    return shown


def _escalation(queue: str, summary: str, priority: str | None) -> tuple[str, dict]:
    inputs = {
        "queue": queue,
        "summary": summary,
        "priority": priority or DEFAULT_PRIORITY,
    }
    return ESCALATION_TOOL, inputs


def action_of(ticket: dict, review: Review) -> tuple[str, dict] | None:
    """The tool a technician's decision runs, with its input, or None for no action."""
    decision = ticket["decision"]
    summary = decision["summary"] or ticket["title"]
    if review.verdict == "rejected":
        return None
    if review.verdict == "corrected":
        return _escalation(review.queue or "", summary, decision["priority"])
    if decision["path"] == "AUTO_FIX":
        return decision["tool"], decision["tool_input"] or {}
    if decision["path"] == "ESCALATE":
        return _escalation(decision["queue"], summary, decision["priority"])
    return None


NO_ACTION = {
    "rejected": "Returned to the desk to handle by hand.",
    "SELF_SERVE": "Steps sent to the requester.",
    "OUT_OF_SCOPE": "Closed as out of scope, and the requester was told.",
}


def routed(ticket: dict, review: Review) -> dict:
    """A ticket the Assistant opened already exists, so a technician's decision only
    confirms its team, moves it, or takes it back to the desk."""
    if review.verdict == "rejected":
        return {"detail": NO_ACTION["rejected"]}
    if review.verdict == "corrected":
        return {
            "detail": f"Ticket {ticket['id']} moved to {review.queue}.",
            "queue": review.queue,
        }
    queue = ticket["decision"]["queue"]
    return {
        "detail": f"Ticket {ticket['id']} confirmed for {queue}, who have it now.",
        "queue": queue,
    }


def carry_out(ticket: dict, review: Review, ledger: actions.Ledger) -> dict:
    """What happens once a technician decides. Every action here is simulated, and
    runs once: a second attempt, after a restart, returns the first outcome."""
    if ticket["origin"] == FROM_ASSISTANT:
        return routed(ticket, review)
    action = action_of(ticket, review)
    if action is None:
        reason = (
            "rejected" if review.verdict == "rejected" else ticket["decision"]["path"]
        )
        return {"detail": NO_ACTION[reason]}
    tool, tool_input = action
    return actions.perform(ledger, ticket["id"], tool, tool_input)


@cache
def _saved_runs() -> list[dict]:
    """The saved evaluations, read once: only a new evaluation run changes them."""
    return runner.load_runs()


def batch_cap_chf() -> float:
    """The most a batch may cost: `QUEUE_BATCH_CAP_CHF`, or CHF 0.25 when unset."""
    return float(os.getenv("QUEUE_BATCH_CAP_CHF") or BATCH_CAP_CHF)


def estimate_chf(tickets: int) -> float | None:
    """What triaging `tickets` should cost on today's model, as the evaluations
    estimate a run: the dearest saved run's cost per ticket, or a typical call's."""
    return runner.estimate_chf(config.queue_model(), tickets, _saved_runs())


def afford(tickets: int) -> float:
    """The batch's estimate, or a refusal when it's over the cap or can't be priced."""
    cost, cap = estimate_chf(tickets), batch_cap_chf()
    if cost is None:
        raise HTTPException(
            409,
            f"{config.queue_model()} has no price, so this batch's cost can't be "
            "stated before it starts. Choose a model with a price.",
        )
    if cost > cap:
        raise HTTPException(
            409,
            f"This batch is about CHF {cost:.2f} in model calls, over the "
            f"CHF {cap:.2f} cap, so it hasn't started. Raise QUEUE_BATCH_CAP_CHF "
            "to allow it.",
        )
    return cost


def check(review: Review) -> None:
    if review.verdict == "corrected" and review.queue not in QUEUES:
        raise HTTPException(422, "Choose the team that should take this ticket.")
    if review.verdict == "rejected" and not review.note:
        raise HTTPException(422, "Say why the decision is wrong.")


def steps_of(observations: list[dict]) -> list[dict]:
    """A trace's steps in order, with offsets from its start, for a timeline."""
    shown = [
        o
        for o in observations
        if o["start_time"] and not o["name"].startswith(HIDDEN_STEPS)
    ]
    if not shown:
        return []
    start = min(o["start_time"] for o in shown)
    steps = []
    for o in sorted(shown, key=lambda o: o["start_time"]):
        end = o["end_time"] or o["start_time"]
        usage = o.get("usage_details") or {}
        steps.append(
            {
                "name": o["name"],
                "type": o["type"],
                "start_ms": round((o["start_time"] - start).total_seconds() * 1000),
                "duration_ms": round((end - o["start_time"]).total_seconds() * 1000),
                "model": o.get("model"),
                "input_tokens": usage.get("input"),
                "output_tokens": usage.get("output"),
                "cost_usd": o.get("total_cost"),
            }
        )
    return steps


CALL_TEXT = 160  # characters of a call's result the route shows


def calls_of(steps: list[dict]) -> list[dict]:
    """The loop's calls, short enough to send every second while a batch runs."""
    return [
        {
            "id": s["id"],
            "turn": s["turn"],
            "tool": s["tool"],
            "input": s["input"],
            "result": s["result"][:CALL_TEXT],
            "ok": s["ok"],
            "time_sec": s["time_sec"],
        }
        for s in steps
    ]


def triage(
    text: str,
    use_retrieval: bool,
    ticket: dict,
    on_step: Callable[[str], None],
    on_update: Callable[[str, dict], None] | None = None,
) -> dict:
    """One Queue ticket through the agent, telling `on_step` each node it finishes."""
    requester = ticket["requester"]["id"]
    steps = triage_steps(text, use_retrieval, requester, "queue", ticket["id"])
    return follow(steps, on_step, on_update)


class Board:
    """The tickets on the board, in dispatch order, and the work on them."""

    def __init__(self, submit: Submit, store: Store | None = None) -> None:
        self._submit = submit
        self._lock = Lock()
        self.store: Store = store or MemoryStore()
        self.tickets: dict[str, dict] = {}

    def restore(self, store: Store) -> list[str]:
        """Read the record back after a restart, and finish what was left."""
        desk = {t["id"]: t for t in retrieval_score.load_split(SOURCE_SPLIT)}
        users = staff()
        records = [
            r
            for r in store.tickets()
            if r["id"] in desk or (r["note"] == FROM_ASSISTANT and r["decision"])
        ]
        batches = {
            b: i for i, b in enumerate(dict.fromkeys(r["batch"] for r in records))
        }

        def shown(r: Saved) -> dict:
            if r["id"] not in desk:
                decision = r["decision"] or {}
                user = users.get(r["requester"], {})
                arrival = {
                    "id": r["id"],
                    "batch": r["batch"],
                    "text": r["text"],
                    "requester": r["requester"],
                    "arrived_at": r["arrived_at"],
                }
                return restored(r, handed_over(arrival, user, decision.get("priority")))
            ticket = desk[r["id"]]
            return restored(
                r, card(ticket, users.get(ticket["requester"], {}), r["batch"])
            )

        with self._lock:
            self.store = store
            self.tickets = {r["id"]: shown(r) for r in records}
            ordered = sorted(
                self.tickets.values(),
                key=lambda t: (batches[t["batch"]], dispatch_order(t)),
            )
            self.tickets = {t["id"]: t for t in ordered}
        unfinished = [r["id"] for r in records if r["state"] in UNFINISHED]
        for ticket_id in unfinished:
            self._submit(lambda ticket_id=ticket_id: self.work(ticket_id))
        return unfinished

    def waiting_at_desk(self) -> list[dict]:
        """The desk's tickets not yet on the board: each kind's oldest, in turn."""
        tickets = retrieval_score.load_split(SOURCE_SPLIT)
        fresh = sorted(
            (t for t in tickets if t["id"] not in self.tickets),
            key=lambda t: t["submitted_at"],
        )
        kinds: dict[str, list[dict]] = {}
        for ticket in fresh:
            kinds.setdefault(family_of(ticket["id"]), []).append(ticket)
        mixed = chain.from_iterable(zip_longest(*kinds.values()))
        return [ticket for ticket in mixed if ticket is not None]

    def load(self, users: dict[str, dict]) -> list[str]:
        """Take the next batch from the desk and start the agent on it, once its
        estimated cost is under the cap."""
        with self._lock:
            taken = sorted(self.waiting_at_desk()[:BATCH_SIZE], key=dispatch_order)
            afford(len(taken))
            batch = self.store.add_batch(
                datetime.now(UTC).strftime("%Y%m%dT%H%M%S"),
                [
                    {
                        "id": t["id"],
                        "text": f"{t['title']}\n\n{t['description']}",
                        "requester": t["requester"],
                    }
                    for t in taken
                ],
            )
            for ticket in taken:
                user = users.get(ticket["requester"], {})
                self.tickets[ticket["id"]] = card(ticket, user, batch)
        for ticket in taken:
            self._submit(lambda ticket_id=ticket["id"]: self.work(ticket_id))
        return [t["id"] for t in taken]

    def hand_over(self, number: str, values: dict) -> dict:
        """Put a ticket the Assistant opened on the board, waiting for a technician.
        `values` is the Assistant run's state. Once only: a ticket already on the
        board is returned as it is."""
        requester = (values.get("requester") or {}).get("id", "")
        proposal = from_assistant(values)
        with self._lock:
            if number in self.tickets:
                return dict(self.tickets[number])
            arrival: Arrival = {
                "id": number,
                "text": values["query"],
                "requester": requester,
            }
            batch = self.store.add_batch(FROM_ASSISTANT, [arrival])
            self.store.decided(number, proposal)
            record = {**arrival, "batch": batch, "arrived_at": now()}
            user = staff().get(requester, {})
            shown = handed_over(record, user, proposal["priority"])
            shown.update(state="review", handover=values.get("handover"))
            shown.update(decided(proposal))
            self.tickets[number] = shown
            return dict(shown)

    def _step(self, ticket_id: str, node: str) -> None:
        """Note a step the agent finished on this ticket, for the live route."""
        with self._lock:
            self.tickets[ticket_id]["steps"] = [*self.tickets[ticket_id]["steps"], node]

    def _calls(self, ticket_id: str, node: str, update: dict) -> None:
        """Keep the loop's calls so far, after each of its turns."""
        if node != "investigate" or "steps" not in update:
            return
        with self._lock:
            self.tickets[ticket_id]["calls"] = calls_of(update["steps"])

    def _update(self, ticket_id: str, **fields: object) -> dict:
        with self._lock:
            self.tickets[ticket_id].update(fields)
            return dict(self.tickets[ticket_id])

    def work(self, ticket_id: str) -> None:
        """Triage one ticket. A failure fails this ticket alone."""
        self.store.started(ticket_id)
        ticket = self._update(ticket_id, state="working")
        trace_id = tracing.new_trace_id(f"queue {ticket['batch']} {ticket_id}")
        started = time.perf_counter()
        try:
            with tracing.trace(
                "queue",
                session_id=f"queue-{ticket['batch']}",
                tags=("queue",),
                metadata={"ticket": ticket_id},
                trace_id=trace_id,
            ):
                result = triage(
                    f"{ticket['title']}\n\n{ticket['description']}",
                    use_retrieval=True,
                    ticket=ticket,
                    on_step=lambda node: self._step(ticket_id, node),
                    on_update=lambda node, update: self._calls(ticket_id, node, update),
                )
            elapsed = time.perf_counter() - started
        except Exception as exc:  # the batch carries on without this ticket
            error = f"{type(exc).__name__}: {exc}"
            self.store.failed(ticket_id, error)
            self._update(ticket_id, state="failed", error=error)
            return
        # Langfuse sends the trace in the background, so the next ticket needn't wait.
        proposal = proposal_of(result, elapsed, trace_id)
        self.store.decided(ticket_id, proposal)
        self._update(ticket_id, state="review", **decided(proposal))

    def review(self, ticket_id: str, review: Review) -> dict:
        """Record a technician's decision, then carry it out."""
        check(review)
        with self._lock:
            ticket = self.tickets.get(ticket_id)
            if ticket is None:
                raise HTTPException(404, "This ticket isn't on the board.")
            if ticket["state"] != "review":
                raise HTTPException(409, "This ticket isn't waiting for a decision.")
            try:
                outcome = carry_out(ticket, review, self.store)
            except (KeyError, TypeError) as exc:
                raise HTTPException(
                    422, f"The proposed fix can't run as written: {exc}"
                ) from exc
            self.store.reviewed(
                ticket_id,
                {
                    "verdict": review.verdict,
                    "seconds": review.seconds,
                    "queue": review.queue,
                    "note": review.note,
                    "reviewer": REVIEWER,
                },
                outcome,
            )
            ticket["state"] = "closed"
            ticket["review"] = {
                **review.model_dump(),
                "outcome": outcome,
                "at": datetime.now(UTC).isoformat(),
            }
            closed = dict(ticket)
        if closed["trace_id"]:
            tracing.verdict(closed["trace_id"], review.verdict, review.note or None)
        return closed

    def get(self, ticket_id: str) -> dict:
        with self._lock:
            if ticket_id not in self.tickets:
                raise HTTPException(404, "This ticket isn't on the board.")
            return dict(self.tickets[ticket_id])

    def view(self) -> dict:
        """Every ticket, the count in each state, and how the batch went."""
        with self._lock:
            tickets = [dict(t) for t in self.tickets.values()]
        # The batch's figures count the desk's tickets: the Assistant's arrive worked.
        batch = [t for t in tickets if t["origin"] == "desk"]
        reviews = [t["review"] for t in batch if t["review"]]
        timed = [t["agent_seconds"] for t in batch if t["agent_seconds"] is not None]
        approved = sum(r["verdict"] == "approved" for r in reviews)
        model_cost = sum(t["cost_chf"] or 0 for t in batch)
        at_desk = len(self.waiting_at_desk())
        return {
            "tickets": tickets,
            "counts": {s: sum(t["state"] == s for t in tickets) for s in STATES},
            "at_desk": at_desk,
            "batch_size": BATCH_SIZE,
            "batch_estimate_chf": estimate_chf(min(BATCH_SIZE, at_desk) or BATCH_SIZE),
            "batch_cap_chf": batch_cap_chf(),
            "queues": QUEUES,
            # A playbook's match counts as sure from here, for the live route's badge.
            "match_bar": bar().sure,
            "value": {
                "model_cost_chf": model_cost,
                "agent_seconds": sum(timed) / len(timed) if timed else None,
                "reviewed": len(reviews),
                "approved": approved,
                "review_seconds": (
                    sum(r["seconds"] for r in reviews) / len(reviews)
                    if reviews
                    else None
                ),
            },
        }


_workers = ThreadPoolExecutor(
    max_workers=in_flight(config.queue_model(), WORKERS), thread_name_prefix="queue"
)
board = Board(_workers.submit)
router = APIRouter()


def start(store: Store) -> list[str]:
    """Open the record when the backend starts, and carry on where it stopped."""
    return board.restore(store)


@router.get("/api/queue", operation_id="read_queue")
def read_queue() -> dict:
    """The board: every ticket, its state, and what the work is worth so far."""
    return board.view()


@router.post("/api/queue/load", operation_id="load_batch")
def load_batch() -> dict:
    """Take the next batch from the service desk and start triage on it."""
    if not board.waiting_at_desk():
        raise HTTPException(409, "The service desk has no more tickets.")
    board.load(staff())
    return board.view()


@router.post("/api/queue/tickets/{ticket_id}/review", operation_id="review_ticket")
def review_ticket(ticket_id: str, review: Review) -> dict:
    """Approve, correct or reject the agent's decision, and carry it out."""
    return board.review(ticket_id, review)


@router.get("/api/queue/tickets/{ticket_id}/trace", operation_id="read_trace")
def read_trace(ticket_id: str) -> dict:
    """The ticket's trace from Langfuse: each step, its time, tokens and cost."""
    ticket = board.get(ticket_id)
    if not ticket["trace_id"]:
        return {"status": "off", "url": None, "steps": []}
    steps = steps_of(tracing.trace_steps(ticket["trace_id"]))
    status = "ready" if steps else "pending"
    return {"status": status, "url": ticket["trace_url"], "steps": steps}

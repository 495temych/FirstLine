"""Snapshots of the API for the static demo, in `dashboard/demo-data/demo/`.

The demo is the same dashboard built with `--mode demo` (`dashboard/src/demo.ts`):
it reads these files instead of calling the API. Each page's GET is saved as it
answers, the board is recorded while a batch runs, and each Assistant example
is recorded down every path its gates allow, with its timing.

    uv run -m backend.export_demo                              # the stub API, free
    uv run -m backend.export_demo --api http://127.0.0.1:8000  # the live one

Against the live API this calls the model: one batch, and each example once per
path through its gates, about CHF 0.02 on the default model. The stub is free.
"""

import argparse
import json
import time
from collections.abc import Callable
from pathlib import Path

import httpx

OUT = Path(__file__).resolve().parents[1] / "dashboard" / "demo-data" / "demo"
PAGES = (
    "health",
    "examples",
    "requesters",
    "evaluations",
    "tickets",
    "stats",
    "overview",
    "agent",
    "retrieval",
    "benchmark",
    "knowledge",
    "safety",
    "roi",
)
POLL = 0.25  # seconds between reads while something runs
PATIENCE = 300.0  # seconds a run or a batch may take before the export stops
UNFINISHED = {"queued", "working"}
PRESETS = Path(__file__).resolve().parents[1] / "dashboard" / "src" / "presets.json"
FIRST_REQUESTER = "s.keller"  # as the Assistant opens, in Assistant.tsx
ASK = {"use_retrieval": True}

Path_ = tuple[tuple[str, bool], ...]  # the answers given at each gate so far


def write(out: Path, path: str, value: object) -> None:
    """One snapshot, at the path the demo reads it from."""
    file = out / f"{path}.json"
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")


def frames_until(
    first: dict, read: Callable[[], dict], done: Callable[[dict], bool]
) -> list[dict]:
    """`first`, then each different answer `read` gives, timed in milliseconds
    from the first, until one is `done`."""
    start = time.monotonic()
    frames = [{"at": 0, "value": first}]
    value = first
    while not done(value):
        time.sleep(POLL)
        at = round((time.monotonic() - start) * 1000)
        if at > PATIENCE * 1000:
            raise TimeoutError("The API took too long. Is it working?")
        value = read()
        if value != frames[-1]["value"]:
            frames.append({"at": at, "value": value})
    return frames


def read_run(client: httpx.Client, run_id: str) -> dict:
    return client.get(f"/api/runs/{run_id}").raise_for_status().json()


def answer(client: httpx.Client, run: dict, gate: str, approved: bool) -> dict:
    """Waits for the run to reach its gate, then answers it."""
    while run["status"] == "running":
        time.sleep(POLL)
        run = read_run(client, run["id"])
    body = {"gate": gate, "approved": approved}
    url = f"/api/runs/{run['id']}/answer"
    return client.post(url, json=body).raise_for_status().json()


def record_run(client: httpx.Client, body: dict, path: Path_ = ()) -> dict:
    """One request, answered as `path` says, timed from its last answer, then
    recorded again for each way the next gate it reaches could be answered."""
    run = client.post("/api/triage", json=body).raise_for_status().json()
    for gate, approved in path:
        run = answer(client, run, gate, approved)
    run_id = run["id"]
    frames = frames_until(
        run, lambda: read_run(client, run_id), lambda r: r["status"] != "running"
    )
    last = frames[-1]["value"]
    answers = {}
    if last["status"] == "waiting" and last.get("pending"):
        gate = last["pending"]["kind"]
        for approved in (True, False):
            key = f"{gate}:{str(approved).lower()}"
            answers[key] = record_run(client, body, (*path, (gate, approved)))
    return {
        "example_id": body.get("ticket_id", ""),
        "text": body["text"],
        "requester": body["requester"],
        "frames": frames,
        "answers": answers,
    }


def record_batch(client: httpx.Client) -> list[dict]:
    """The board from the moment a batch is loaded until it's all worked,
    showing only that batch, whatever the API held before."""
    first = client.post("/api/queue/load").raise_for_status().json()
    ours = {t["id"] for t in first["tickets"] if t["state"] in UNFINISHED}

    def only_ours(view: dict) -> dict:
        return {**view, "tickets": [t for t in view["tickets"] if t["id"] in ours]}

    return frames_until(
        only_ours(first),
        lambda: only_ours(client.get("/api/queue").raise_for_status().json()),
        lambda view: not any(t["state"] in UNFINISHED for t in view["tickets"]),
    )


def export(client: httpx.Client, out: Path = OUT) -> None:
    """Every snapshot the demo reads, from the API `client` talks to."""
    for page in PAGES:
        write(out, page, client.get(f"/api/{page}").raise_for_status().json())
    # The board as a visitor finds it: empty, with the batch still to load.
    board = client.get("/api/queue").raise_for_status().json()
    write(out, "queue", {**board, "tickets": []})
    batch = record_batch(client)
    write(out, "queue/batch", batch)
    # The audit trail once the batch is in, with a trace for each of its tickets.
    trail = client.get("/api/audit").raise_for_status().json()
    write(out, "audit", trail)
    traced = {t["id"] for t in batch[-1]["value"]["tickets"]}
    traced |= {e["id"] for e in trail["entries"] if e["has_trace"]}
    for ticket_id in sorted(traced):
        trace = client.get(f"/api/queue/tickets/{ticket_id}/trace")
        write(out, f"queue/tickets/{ticket_id}/trace", trace.raise_for_status().json())
    write(out, "assistant", [record_run(client, body) for body in requests(client)])


def requests(client: httpx.Client) -> list[dict]:
    """What a visitor can send: the real tickets with their requester, and the
    short requests as the Assistant's first requester."""
    examples = client.get("/api/examples").raise_for_status().json()
    short = json.loads(PRESETS.read_text(encoding="utf-8"))
    return [
        *(
            {
                **ASK,
                "text": e["text"],
                "requester": e["requester"],
                "ticket_id": e["id"],
            }
            for e in examples
        ),
        *({**ASK, "text": text, "requester": FIRST_REQUESTER} for text in short),
    ]


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Snapshots of the API for the static demo."
    )
    parser.add_argument("--api", default="http://127.0.0.1:8012")
    args = parser.parse_args()
    with httpx.Client(base_url=args.api, timeout=60) as client:
        export(client)
    print(f"Wrote the demo's snapshots to {OUT}")


if __name__ == "__main__":
    main()

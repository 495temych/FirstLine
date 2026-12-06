"""The demo's exporter, against a small fake of the API."""

import json

import httpx
import pytest

from backend import export_demo


class FakeApi:
    """Answers like the API: a batch that works over two reads, and runs that
    reach a gate on their second read and end once it's answered."""

    def __init__(self) -> None:
        self.reads: dict[str, int] = {}
        self.board_reads = 0
        self.runs = 0

    def run(self, run_id: str, status: str, **extra) -> dict:
        return {"id": run_id, "status": status, "pending": None, **extra}

    def handle(self, request: httpx.Request) -> httpx.Response:
        path = request.url.path.removeprefix("/api/")
        if request.method == "POST":
            return httpx.Response(200, json=self.post(path, request))
        return httpx.Response(200, json=self.get(path))

    def post(self, path: str, request: httpx.Request) -> dict:
        if path == "queue/load":
            return self.board("queued")
        if path == "triage":
            self.runs += 1
            run_id = f"r{self.runs}"
            self.reads[run_id] = 0
            return self.run(run_id, "running")
        run_id = path.split("/")[1]
        approved = json.loads(request.content)["approved"]
        return self.run(run_id, "done", approved=approved)

    def get(self, path: str) -> object:
        if path == "queue":
            self.board_reads += 1
            return self.board("working" if self.board_reads < 3 else "review")
        if path == "examples":
            return [{"id": "INC-1", "text": "VPN down", "requester": "a.b"}]
        if path.startswith("runs/"):
            run_id = path.split("/")[1]
            self.reads[run_id] += 1
            gate = {"kind": "confirm_fix"}
            return self.run(run_id, "waiting", pending=gate)
        if path.endswith("/trace"):
            return {"status": "off"}
        if path == "audit":
            entries = [
                {"id": "OLD", "has_trace": True},
                {"id": "T1", "has_trace": False},
            ]
            return {"entries": entries, "counts": {}}
        return {"page": path}

    def board(self, state: str) -> dict:
        old = {"id": "OLD", "state": "closed"}
        tickets = [{"id": "T1", "state": state}, {"id": "T2", "state": state}]
        return {"tickets": [old, *tickets] if state != "queued" else tickets}


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(export_demo, "POLL", 0)
    api = FakeApi()
    with httpx.Client(
        base_url="http://api", transport=httpx.MockTransport(api.handle)
    ) as c:
        yield c


def read(out, path):
    return json.loads((out / f"{path}.json").read_text(encoding="utf-8"))


def test_the_export_saves_every_page_the_board_and_each_request(client, tmp_path):
    export_demo.export(client, tmp_path)
    assert read(tmp_path, "safety") == {"page": "safety"}
    # The board opens empty, then plays only the batch the export loaded.
    assert read(tmp_path, "queue")["tickets"] == []
    batch = read(tmp_path, "queue/batch")
    assert batch[0]["at"] == 0
    assert [t["id"] for t in batch[-1]["value"]["tickets"]] == ["T1", "T2"]
    assert all(t["state"] == "review" for t in batch[-1]["value"]["tickets"])
    assert read(tmp_path, "queue/tickets/T1/trace") == {"status": "off"}
    # The audit trail, with a trace for an older ticket it lists, too.
    assert [e["id"] for e in read(tmp_path, "audit")["entries"]] == ["OLD", "T1"]
    assert read(tmp_path, "queue/tickets/OLD/trace") == {"status": "off"}
    recordings = read(tmp_path, "assistant")
    short = json.loads(export_demo.PRESETS.read_text(encoding="utf-8"))
    assert len(recordings) == 1 + len(short)
    first = recordings[0]
    assert first["example_id"] == "INC-1"
    assert first["frames"][-1]["value"]["status"] == "waiting"
    # Each answer at the gate is its own recording, from a fresh run.
    assert set(first["answers"]) == {"confirm_fix:true", "confirm_fix:false"}
    declined = first["answers"]["confirm_fix:false"]["frames"][0]["value"]
    assert declined["approved"] is False
    assert recordings[1]["requester"] == export_demo.FIRST_REQUESTER


def test_the_export_stops_when_the_api_never_finishes(monkeypatch):
    monkeypatch.setattr(export_demo, "POLL", 0)
    monkeypatch.setattr(export_demo, "PATIENCE", 0)
    ticks = iter(range(1000))
    monkeypatch.setattr(export_demo.time, "monotonic", lambda: next(ticks))
    with pytest.raises(TimeoutError):
        export_demo.frames_until({"n": 0}, lambda: {"n": 1}, lambda _: False)

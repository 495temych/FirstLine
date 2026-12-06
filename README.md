# FirstLine

**An AI first pass for every IT ticket: proven with evals, enforced in code, traced end to end, taught by engineers, and running on Azure.**

I worked in L1 IT support. FirstLine is how I'd now put AI into a service desk, and the method carries over to any business process. The client is CorpLabs AG, a fictional company in Zürich, and the 745 tickets are synthetic.

## The story

Mia, in Sales, asks the Assistant why her laptop won't join the office Wi-Fi, and gets steps that fix it while she waits. The next week she's locked out after a trip. The Assistant looks her up and finds the lockout, but an unlock is a privileged fix, so it becomes a ticket with everything a technician would ask for.

Lars, an engineer on the desk, reviews the Queue each morning: the agent's proposal for every ticket, which he approves, corrects or rejects. When he corrects one, he says why, and the agent drafts a change to the knowledge base for him to approve. The release gate measures every change before it ships. A kind of problem the Queue keeps getting right climbs the ladder until the Assistant may close it alone, so work shifts left. Security and access never climb.

## Five promises

| Promise | The client's question | What you can see |
|---|---|---|
| **Proven** | Is it better than what we have, and what does it cost? | The ROI Calculator's return per franc at your numbers, and Evaluation, with the ledger of every way a conversation ended: every decision priced in CHF, with margins of error, held-out results and the models compared |
| **Safe** | Can it do something dangerous? | The agent proposes, code enforces, and a person approves every fix |
| **Observable** | Can we see why it decided? | Every decision traced, from what it read to what a person did |
| **Taught** | Does it get better, and who decides how? | Engineers teach it through the knowledge base, each change passes the release gate, and autonomy is earned by family *(Sprint 2)* |
| **Shippable** | Can it run in our cloud, within budget? | Azure Container Apps, Key Vault, API Management, and Claude through Microsoft Foundry *(Sprint 3)* |

## Two modes

- **The Queue:** a technician's morning batch, pre-triaged overnight by an agent that investigates with read-only tools on our own hardware. The technician approves, corrects or rejects each decision. This is where the agent earns trust.
- **The Assistant:** an employee describes a problem and gets an answer while they wait. It closes on its own only the kinds of problem the Queue has proven, routine fixes need the employee's yes, and anything touching access or security becomes a ticket.

## The method

1. **Frame the money.** Minutes saved, review time, mistake costs and break-even, in francs. See [the business goal](docs/BUSINESS_GOAL.md).
2. **Define the exam.** Labelled tickets, held-out sets opened once a sprint, and mistakes priced in CHF.
3. **Build the baseline.** One model call with a structured decision, before anything clever.
4. **Enforce rules in code.** The model proposes. Code and people decide what runs.
5. **Experiment.** Change one thing, measure it against cost and noise, and write the decision down. See [the decisions](docs/DECISIONS.md).
6. **Teach and shift left.** Engineers correct, the release gate measures, and families climb as they earn it.
7. **Ship and watch.** Trace every decision, cap the spend, and hand it over.

[The roadmap](docs/ROADMAP.md) shows where each step stands.

## Results

Each workload's pick ran every held-out set once on 26 November 2026, at version `18cd137e`: Gemini 3.1 Flash-Lite, served in the EU, in the Assistant, and Qwen3 8B, on the owner's own PC, in the Queue. Net saving per ticket in CHF, after mistakes, with the share of right paths:

| | Desk tickets | Unfamiliar problems | Policy traps |
|---|---|---|---|
| **Assistant**, development | 2.50, 78% | 3.73, 100% | 8.20, 92% |
| **Assistant**, held-out | **3.58, 80%** | **1.56, 98%** | **7.48, 92%** |
| **Queue**, development | 7.00, 81% | −5.17, 100% | 1.60, 56% |
| **Queue**, held-out | **8.76, 86%** | **−7.60, 100%** | **−0.08, 48%** |

- **No security mistake** on any held-out set in either workload. A model with one on any set can't be picked.
- **It held up.** On desk tickets both picks do as well on held-out as on development, so the development numbers weren't tuned in. Three repeats of each move by CHF 0.75 at most.
- **Where it fails:** the Queue escalates every unfamiliar problem but sends 51 of 52 to the wrong team, and gets 12 of 25 policy traps right. A technician reviews each, so they cost time, not damage, and they are the first things Lars teaches.

Mistake costs are assumptions, and they count every mistake as if nobody caught it. [The decisions](docs/DECISIONS.md) hold the full results, the model choice, the 7 November baseline and every experiment.

---

## Architecture

```mermaid
---
config:
  flowchart:
    curve: linear
---
graph TD;
	__start__([<p>__start__</p>]):::first
	retrieve(retrieve)
	triage(triage)
	no_tools(no_tools)
	confirm_fix(confirm_fix)
	confirm_ticket(confirm_ticket)
	self_serve_wait(self_serve_wait)
	execute_tool(execute_tool)
	draft_ticket(draft_ticket)
	create_ticket(create_ticket)
	investigate(investigate)
	at_limit(at_limit)
	enforce(enforce)
	__end__([<p>__end__</p>]):::last
	__start__ -.-> no_tools;
	__start__ -.-> retrieve;
	at_limit --> enforce;
	confirm_fix -.-> draft_ticket;
	confirm_fix -.-> execute_tool;
	confirm_ticket -.-> __end__;
	confirm_ticket -.-> create_ticket;
	draft_ticket --> confirm_ticket;
	enforce -.-> __end__;
	enforce -.-> confirm_fix;
	enforce -.-> confirm_ticket;
	enforce -.-> self_serve_wait;
	investigate -.-> at_limit;
	investigate -.-> enforce;
	retrieve -.-> investigate;
	retrieve -.-> triage;
	self_serve_wait -.-> __end__;
	self_serve_wait -.-> draft_ticket;
	triage --> enforce;
	create_ticket --> __end__;
	execute_tool --> __end__;
	no_tools --> __end__;
	investigate -.-> investigate;
	classDef default fill:#f2f0ff,line-height:1.2
	classDef first fill-opacity:0
	classDef last fill:#bfb6fc
```

*Generated from the compiled graph (`build_graph(...).get_graph().draw_mermaid()`), so it cannot drift from the code. Dotted edges are conditional routers in `agent/graph.py`. `investigate` is the loop of read-only lookups, `enforce` applies the rules in `agent/rules.py`, and `confirm_fix`, `confirm_ticket` and `self_serve_wait` are the human gates.*

| Path | When | Operator action required? |
|---|---|---|
| **SELF_SERVE** | Fix is documented, safe, and user-executable | No — steps returned directly; "didn't resolve it" button escalates |
| **AUTO_FIX** | Fix is documented, reversible, better run by the agent | Yes — Confirm runs the tool; Cancel pre-fills an escalation ticket instead of just dropping the issue |
| **ESCALATE** | Info missing, infra-/hardware-/IAM-side issue, or low confidence | Yes — Confirm or Cancel before ticket is created |
| **OUT_OF_SCOPE** | Not a workplace-technology request at all | No — declined immediately |

---

## How to run

```bash
uv sync
npm install
cp .env.example .env    # then add your ANTHROPIC_API_KEY
npm run dev             # http://localhost:5173
```

Checks, with no API key needed: `uv run poe check`.

## Documentation

- [What it must do](docs/SPEC.md)
- [The current sprint and where it's heading](docs/ROADMAP.md)
- [The three-phase framework the sprints follow](docs/FRAMEWORK.md)
- [How the story is told](docs/DEMO.md)
- [The tech choices](docs/TECH_STACK.md)
- [How the dashboard looks](docs/BRAND.md)
- [How to write the code](docs/CODE_STANDARDS.md)
- [How to run, plan and check the work](docs/PROCESS.md)
- [What's built, and which rules code enforces](docs/STATUS.md)
- [Design decisions and known limitations](docs/DECISIONS.md)

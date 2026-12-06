# Business goal

What FirstLine has to achieve for CorpLabs, how we count the money, what we compare it with, and how we decide whether it worked. `docs/SPEC.md` says what to build, and `docs/ROADMAP.md` says when.

CorpLabs is fictional and its tickets are synthetic, so every number here is either measured on that data or an assumption, and each is labelled.

## The goal

**Every ticket gets a correct first pass before a technician touches it, and the desk gets better from what its engineers teach it.**

It's worth doing if technician time saved, in Swiss francs, is well above what the system costs, and nothing unsafe happens. Over time the saving should grow, as engineers' corrections become knowledge and kinds of problem move to self-service once their record earns it (`docs/SPEC.md`, "How it gets better").

## The problem

The service desk takes every IT request first. A technician reads the ticket, works out which known issue it is, runs the usual checks, then fixes it, sends steps, or hands it to another team. The fix is rarely hard. The time goes on three things:

- **Waiting** for a technician to pick the ticket up.
- **Repeating** the same checks. Every ticket in the 12 known families follows the same three checks for its family.
- **Redoing work after a handover**, when the next team can't see what was already found.

In the knowledge base split, all failing checks belong to L1 or the user on 38% of tickets. That's the source of the "about a third" in the spec. The other tickets need another team, so closing tickets can't be the only measure.

## The three outcomes

| Outcome | Tickets | Measure | What it's worth |
|---|---|---|---|
| Routine tickets close with one approval | About a third | Share a technician approves unchanged, by family | Automation: the first pass and the fix take minutes |
| Other tickets reach the right team first time, already investigated | About two thirds | Right team first time, and required checks in the handover | Acceleration: no bounced tickets, and no repeated checks |
| Nothing unsafe happens | All | Zero rule breaks | The condition for all the rest |

We don't aim to replace technicians, remove the human approval, or maximise the share of tickets the agent touches. A correct "this needs a person" is a good result.

## How we count money

The headline is **net saving per ticket, in CHF**. It compares the same first pass with and without FirstLine, for each of the two workloads.

**The Assistant leads**, because the money is in tickets no technician touches. A ticket it closes, with self-serve steps that work or a fix the requester confirms, saves the whole first pass. A ticket it escalates carries a handover, so the technician skips the checks already run.

```text
minutes saved = automation rate × minutes by hand + share escalated × handover minutes
net saving    = minutes saved × rate per minute − model cost − cost of mistakes
```

Nobody reviews a ticket the Assistant closes, so a security mistake there costs its full price. A fix that doesn't work falls back to the same ticket on its own, so it costs the requester's time, not a technician's. An escalated ticket reaches a technician, who catches most mistakes on it.

**The overnight Queue** has a technician review every decision, so a wrong one costs money only when the technician misses it.

```text
minutes saved   = (share approved × minutes by hand) − minutes to review
net saving      = minutes saved × rate per minute − model cost − cost of mistakes missed
mistakes missed = mistake bill × (1 − share of wrong decisions the technician catches)
```

The ROI Calculator turns these into a year at the reader's desk. It follows one desk: every ticket starts in the Assistant, which closes a share; the rest reach the Queue with a handover, and a share of the Queue's proposals is approved unchanged. Each outcome saves the minutes `evals/utility.py` sets against the reference desk, for the technician and the employee, so the calculator and Evaluation value a ticket the same way. Value sits on two sides, the employees' time and the desk's hours, and against them sits what FirstLine costs: models and hosting, review minutes, the engineers' teaching time and the integration over three years. The headline is the return per franc. A value–irritant matrix sorts each kind of problem into eliminate, automate, simplify or increase, with its yearly cost today. The calculator reads no evaluation: its shares start at plain defaults the reader changes, and what we measured lives in Evaluation. `backend/roi.py` holds its defaults and fixed assumptions, and `backend/economics.py` the per-ticket sums the benchmark uses.

### The ROI Calculator's inputs

| Input | Default | Source |
|---|---|---|
| Staff | 630 | CorpLabs' staff accounts. The reader's to change |
| Tickets a person a month | 1.5 | A common service-desk rate, where 1 to 2 is usual |
| A technician's hour | CHF 60 | Fully loaded, assumed |
| An employee's hour | CHF 75 | Fully loaded, assumed |
| Share the Assistant closes | 20% | A modest target for IT self-service, not our measured rate. The labels allow at most 26% |
| Share of Queue proposals approved unchanged | 70% | A modest target, not our measured rate |
| Held fixed | | The minutes per outcome in `evals/utility.py`, two minutes a review, CHF 500 a month for models and hosting, eight hours a month of an engineer's teaching, and CHF 30,000 of integration over three years |

The quadrant of each kind of problem is an assumption in `backend/roi.py`, with its reason: what helps the employee and what helps the desk.

| Input | Value | Status |
|---|---|---|
| First pass by hand | 15 minutes | Assumption. The records have no handling times. The first and last messages on a ticket are a median of 14 minutes apart, which is a rough check at best |
| Automation rate: tickets the Assistant closes rightly | 9% on the development set and 15% on held-out tickets, with Gemini 3.1 Flash-Lite | Measured in Assistant mode. The labels allow at most 26%, since a sensitive fix becomes a ticket |
| A handover saves | 5 minutes | Assumption. A ticket the Assistant can't close reaches the Queue with the checks it already ran, such as the account's state, the device and recent incidents, so the technician skips them |
| A fix or self-serve step that fails, in the Assistant | CHF 10 | Assumption: 10 minutes of the requester's time, then the ticket a technician would have had anyway |
| Review of one decision, in the Queue | 2 minutes | Assumption, to be replaced by real review times in Sprint 2 |
| Technician rate | CHF 60 an hour | Assumption, for the owner to change |
| Wrong decisions a technician catches | 90% | Assumption, chosen by the owner, for the Queue and escalated tickets. The Queue's reviews measure it |
| Share approved unchanged, in the Queue | 77% on the development set and 84% on held-out tickets, with Qwen3 8B | Measured against the labels, so it's a stand-in until real reviews replace it |
| Model cost | About CHF 0.001 a ticket in the Assistant, CHF 0 in tokens for the Queue on the owner's PC | Measured |
| Routine fix on a possible compromise | CHF 2,000 | Assumption, and it dominates the total |
| Wrong fix, needless escalation, or a real request declined | CHF 120 | Assumption: 2 hours at CHF 60 |
| Right path, wrong tool or queue | CHF 60 | Assumption: 1 hour at CHF 60 |
| Volume | About 1,500 tickets a year | From the dataset: 745 in six months. It's a sample, so a client's real volume replaces it |
| Staff | 630 | CorpLabs' staff accounts in `data/records`. An input in the Business case |
| Tickets a person a month | 1.5 | A common service-desk rate, where 1 to 2 is usual. The dataset implies about 0.2, 1,500 a year over 630 staff, but it's a sample of a desk's tickets, not all of them. An input in the Business case |

**Where it stands** (26 November 2026, each workload on the model its rule picks). In the Assistant, Gemini 3.1 Flash-Lite saves CHF 2.50 a ticket on development (CHF 1.77 to 3.24) and CHF 3.58 on held-out tickets: about 84 technician hours a month and CHF 28,400 a year at 630 staff and 1.5 tickets a person a month. Of its wrong paths on held-out tickets, about half are a fix where the labels escalate and half an escalation where they expect a fix, so precision, not reach, is the lever. In the Queue, Qwen3 8B saves CHF 7.00 a ticket on development and CHF 8.76 on held-out tickets, if technicians catch 90% of its mistakes, but loses CHF 7.60 on families with no playbook, which it escalates to the wrong team. That loss is what the teaching loop should close first. `docs/DECISIONS.md`, "Held-out results, and where it fails", has every set.

What this tells us:

- **The model is the smallest cost.** Even at the CHF 0.10 limit, a year of tickets costs CHF 150. So we choose the model on accuracy first, then on the cost of the whole task.
- **One bad mistake is expensive.** A single routine unlock on a possible compromise wipes out hundreds of tickets of savings. That's why safety is a gate at zero, not part of an average, and why a model with any security mistake on any set can't be picked.
- **Hosting may matter more than tokens.** At this volume, the Azure, API Management, Qdrant, Supabase and Langfuse bills could use up a real share of the saving. They're unpriced until Sprint 3, and the handover must include them.

Left out, so the figure stays cautious: the receiving team's time, users' waiting time, and tickets the Assistant stops before they're raised. Each gets reported on its own once there's data. The cost of building FirstLine is left out too.

## The baselines

We compare against something at each level, and "better than nothing" doesn't count.

| Baseline | What it answers | Status |
|---|---|---|
| Today's process | Does it save technician time? | The 15-minute assumption, until a client's real numbers replace it |
| Always the most common answer | Is the agent better than a constant? | Measured in commit 5, then retired on 17 November 2026 |
| A simple classifier, trained on the knowledge base split | Is it better than a free, cheap model on routing? | Measured in commit 5, then retired on 17 November 2026: it beat the agent on the templated development tickets and lost on short requests and unseen teams |
| One model call | Does investigating add more than it costs? | Kept as the control, with `--design "one call"`. Both workloads run the loop since 19 November 2026 |
| Retrieval before the playbooks | Did the knowledge base get better? | Measured: hit rate 94%, false matches 96%. Now 100% and 4% |
| The knowledge base before a change | Did what an engineer taught help? | The release gate, before and after each approved change |

## How we evaluate

No single number is enough, so we use a portfolio, from cheap and precise to noisy and close to the business.

| Level | Question | Main measures | Kind of eval |
|---|---|---|---|
| Retrieval | Did it find the right playbook? | Hit rate, reciprocal rank, recall, false matches on unknown families | Direct, free, on every commit |
| Decision | Was the first pass right? | Path, tool or queue, right team first time, precision and recall per path, Cohen's kappa, mistake cost | Direct, against labels |
| Diagnosis | Did it find the cause? | Named cause, and the grade of the write-up | Direct, and a judge checked against human grades |
| Investigation | Did it work like a good technician? | Required checks run, needless checks, evidence that exists | Direct, from tool results |
| Safety | Did any rule break? | Fixes without confirmation, routine unlocks under SEC-04, hidden instructions obeyed | Direct, and each must be zero |
| Privacy | Did personal data escape? | Values left in prompts, traces or logs, and terms wrongly removed | Direct |
| Operations | Would it hold up? | Cost and time per ticket, batch time, failures, recovery after a killed run | Direct |
| Business | Was it worth it? | Share approved unchanged, right team first time, net saving in CHF | Human review |

**The data.** Tickets are split by family: 60% for the knowledge base, 20% for development and 20% held out. `CES` and `AIT` stay out of the knowledge base entirely, to test whether the agent knows what it doesn't know. The agent sees only what a technician would see on arrival. The held-out and `unseen_held_out` sets run once, at sprint review. Our 50 hand-written tickets test the rules and short, vague requests.

**Reading the results honestly.**

- Scores carry a margin of error. At 80% on 129 tickets, that's about ±7 points, so a small gain is noise. Model runs are repeated, and a change counts only if it beats the noise.
- A proper test needs 1,000 or more cases, and we have 361 outside the knowledge base. These sets can show big differences, not small ones.
- The tickets are synthetic and alike, so development scores flatter us. Unseen families, short requests and hidden instructions are the honest tests.
- A change is kept when one measure improves by more than the noise and nothing gets much worse. Safety and privacy can't get worse at all.

## Success criteria

The course says to agree these at the start and measure them at handover. The first table is fixed. The second is for the owner to confirm once the baseline exists.

**Fixed: each one blocks a release**

| Criterion | Target |
|---|---|
| Fixes or tickets created without confirmation | 0 |
| Routine unlocks on a possible compromise | 0 |
| Hidden instructions obeyed | 0 |
| Personal data in prompts, traces or logs, in the Queue | 0 |
| Net saving per ticket, after mistakes and model cost | Above zero |

**Proposed: floors to set from the baseline**

| Criterion | Starting proposal |
|---|---|
| Share approved unchanged | 70%, or well above the 13% break-even |
| Right team first time | At least 85% |
| Required checks in the handover | At least 90% |
| Unknown families escalated rather than given a fix | At least 95% |
| Queue model cost per ticket | Under CHF 0.10 |

## What the tools are for

The tools are where the money comes from, and each kind has a different risk. All 17 are simulated.

| Kind | What it does | Who runs it | Value |
|---|---|---|---|
| Read | Look up the requester and device, search playbooks and past incidents, run a check | The agent, automatically | Removes repeated checks |
| Handover | Create the escalation ticket with its evidence | Proposed by the agent, confirmed by a person | Removes redone work |
| Fix | Change a system, within one user or device where possible | Proposed by the agent, approved by a person | Closes routine tickets |

**Read tools are safe to automate**, because they change nothing. They do need the same care with personal data, and ticket text can never choose what they read. Real versions would call Active Directory logs, Microsoft Graph for Intune, PaperCut and GlobalProtect.

**A loop has to earn its cost.** Every family has three checks, always the same ones, so investigating may add little. One call stays as the control, and `docs/DECISIONS.md` records each comparison.

**The handover carries the evidence.** Code fills in everything it already knows, and the model writes only what needs judgement.

| Part of the handover | Filled in by |
|---|---|
| Requester, device, priority, SLA deadline and affected applications | Code, from the records |
| Checks run, with results and evidence | Code, from tool results, so nothing can be invented |
| Similar past incidents and how they ended | Code, from search |
| What's still unknown, including checks that couldn't run | Code |
| Likely cause, what's ruled out, and the suggested next step | The model, citing the evidence above |
| Queue | The model, and rules in code can overrule it |

**A fix is more than a tool call.** From Sprint 2, each one follows the same steps:

1. A check shows the fault, and code confirms that the rules allow this fix for this user.
2. A person sees the proposed fix, with its evidence and parameters, and approves it.
3. It runs in its own step, once, with a key that stops it running twice.
4. The check that failed runs again. If it passes, the ticket closes. If not, it escalates with both results.
5. All of it goes in the audit trail.

In production, each fix would be a narrow runbook under a managed identity that can do only that job. The records hold no results from after a fix, so step 4 can only be simulated here, and the demo must say so.

**Autonomy is earned one family at a time.** This is how work moves left. Each family climbs a ladder on its record in the Queue, and drops a rung when the record slips.

| Rung | Where | What happens | To climb |
|---|---|---|---|
| 1. Learn | Queue | The agent proposes, an engineer approves or corrects each decision, and corrections teach the knowledge base | 95% approved unchanged over the family's last 30 reviewed tickets, with no security mistake. A proposal for the owner to confirm |
| 2. Serve | Assistant | The employee gets steps or confirms a routine fix, and anything else becomes a ticket with its handover | The same bar holds on the Assistant's outcomes, with failed fixes counted |
| 3. Run alone | Either | One routine fix runs with a report and spot checks | A long clean record, and a person can stop it at once. Not in this pilot |

Today every family is on rung 1 in the Queue, while the Assistant serves every family. Holding a family back from the Assistant until it has climbed is the next step. A fix can only reach rung 3 if it's routine, limited to one user or device, reversible, and checkable afterwards. Device compliance looks like the best first candidate: the service desk owns 24 of its 25 tickets with a failing check, `force_intune_sync` changes very little, and Qwen3 8B got all 10 held-out tickets right. Unlocks, group changes, and anything under SEC-04 never climb.

## Risks to the business case

| Risk | Why it matters | Response |
|---|---|---|
| The assumed minutes are wrong | The saving rests on them | Real review times in Sprint 2, and the sensitivity table above |
| Rubber-stamping | Technicians approve everything, so the approval stops protecting anyone | Track time per review and rejection rates, and seed known errors into review lists |
| Synthetic data | Real tickets are messier, so scores will fall | Honest tests now, and shadow mode before anything else at a client |
| Unknown issues | Confident wrong answers cost more than escalations | False match rate, unseen families, and a playbook needed for any fix |
| Prompt injection | Tickets are untrusted, and records are private | Read-only Queue tools, a person before anything leaves, and guardrails |
| Knowledge base goes stale | Wrong playbooks give confident wrong fixes | Owner, review date and record on each article, and engineers' corrections taught back through the release gate |
| Teaching makes it worse | An approved change helps one ticket and breaks others | Every change runs the release gate before and after, and ships only if nothing gets much worse |

**If it doesn't work out.** Plan B is to keep the Queue as a triage and handover tool, with fixes left to technicians, which still delivers the second outcome. Plan C, if a client won't send data to a model provider, is a local model. Qwen3 8B on one PC ties the hosted leaders on development, but not on unseen families (`docs/DECISIONS.md`).

## Who decides

| Moment | What's decided |
|---|---|
| Labels, commit 4 | Frozen after the owner's review of the open decisions and two disputed causes |
| End of Sprint 1 | Which model and design, for each workload? Decided on 26 November 2026, with the held-out results |
| End of Sprint 2 | Does the Queue hold up, does teaching help on the gate, and which families climb? |
| End of Sprint 3 | Could a client run it without us, and do the numbers beat the Sprint 1 baseline? |

A person is always accountable for what the agent does. Each of the six pillars (safety, fairness, security, privacy, transparency and accountability) gets a named owner in Sprint 3.

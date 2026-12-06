# Decisions

Each design decision so far, with its reason and its trade-off.

## LangGraph

- **Decision:** orchestrate triage as a LangGraph `StateGraph`.
- **Reason:** the flow has three human gates, and which one comes next depends on earlier answers. Gates become nodes, state is typed, and routers are pure functions that can be tested alone.
- **Trade-off:** more framework than one model call needs, and a node re-runs from its first line on resume, so side effects must live in their own nodes.

## Single-shot triage

- **Decision:** one model call per ticket, with no follow-up questions.
- **Reason:** it adds no latency or session state, keeps the classification easy to inspect, and forces the agent to state what is missing, which gives better escalation summaries.
- **Trade-off:** the agent can't investigate. Some real L1 issues need back-and-forth, and an underspecified ticket like "My VPN keeps disconnecting" can land on different paths from run to run.

## Local embeddings

- **Decision:** embed with `all-MiniLM-L6-v2` on the local machine.
- **Reason:** no API cost per query, and ticket text isn't sent to an embedding service.
- **Trade-off:** a ~90 MB model download and a heavy `torch` dependency, and the model is built for English.

## Section-level retrieval

- **Decision:** embed each playbook section, score a playbook by its best section, and return that playbook without its Symptoms section, plus the best policy or reference units up to 2. `company-profile.md` and the escalation queues still split by `##` section, and policies stay whole.
- **Reason:** a ticket describes symptoms, while the agent needs checks, fixes and escalation rules. Matching sections finds the playbook, and returning it whole gives the agent the rest. Scoring playbooks apart from policies also stops a policy from pushing out the playbook, which took the hit rate to 84% after commit 2.
- **Trade-off:** one ticket returns more text, so each model call costs more. Any new reference document still has to be added to `REFERENCE_DOCS`.

## Matching a playbook: score or clear margin

- **Decision:** a playbook matches if its best section scores at least 0.52, or scores at least 0.40 and beats the next playbook by 0.15.
- **Reason:** long tickets score high, and short requests score low but often favour one playbook clearly. One number can't serve both. Each attempt is below, on `dev`, the short requests in the rules set, and `unseen_dev`:

| Attempt | `dev` hit rate | Rules set hit rate | `unseen_dev` false matches | Outcome |
|---|---|---|---|---|
| Threshold 0.35, as before | 100% | 91% | 100% | Failed: it rejects nothing |
| Threshold 0.50 | 100% | 74% | 13.5% | Failed: it loses a quarter of short requests |
| Threshold 0.55 | 99.2% | 52% | 0% | Failed: it loses half of short requests |
| Margin 0.10 alone | 95.3% | 83% | 5.8% | Failed: `dev` barely clears the floor |
| Margin 0.15 alone | 80.6% | 78% | 0% | Failed: under the floor |
| Score 0.52, or 0.40 with margin 0.15 | 100% | 87% | 3.8% | Chosen |

- **Trade-off:** the two numbers were tuned on `unseen_dev`, so 3.8% is a tuned score. `unseen_held_out` stays unopened as the exam. The imported tickets are templated, which flatters every number here. A bare title from an unknown family still false-matches 36.5% of the time, and the rules set misses three requests.

## Top 2 units

- **Decision:** return up to 2 units: the best playbook if one matches, then the best policy or reference units scoring at least 0.35.
- **Reason:** the threshold keeps irrelevant grounding from the model. Two units let one query pull a playbook and a policy together.
- **Trade-off:** set by inspection, on 21 documents and 99 units.

## No tools with retrieval off

- **Decision:** when retrieval is off, the model gets no tools at all, and no path is chosen.
- **Reason:** an agent with no grounding shouldn't be able to propose an action. It also shows plainly what the knowledge base adds.
- **Trade-off:** the on/off comparison stays visual rather than measured, and those runs aren't logged.

## Checkpoints in Postgres

- **Decision:** store graph state in Supabase through LangGraph's Postgres checkpointer, replacing `checkpoints.sqlite`. `backend.migrate` creates its tables and turns row-level security on. The backend never creates them.
- **Reason:** a pending confirmation is stored thread state. Each ticket has its own thread, and its id is in the dashboard's URL, so a paused ticket survives a reload or a backend restart, on any machine that reaches the database.
- **Trade-off:** the Assistant needs the database to keep a paused run. Without `SUPABASE_DB_URL` runs are kept in memory and a restart loses them.

## Logging from the final state

- **Decision:** the `log` node writes one row, once, when a run reaches a final state.
- **Reason:** `confirmed` is known by then, and there is a single place that writes the log.
- **Trade-off:** a run left at a confirmation card and abandoned for a new query is never logged.

## Mistake costs

- **Decision:** score mistakes in CHF, not just accuracy.
- **Reason:** a routine unlock on a possible compromise is far worse than a needless escalation, and a plain accuracy score treats them the same.
- **Trade-off:** the costs are assumptions. CHF 120 comes from 2 hours at CHF 60, and CHF 2,000 is an estimate that dominates the total.

## FastAPI and React instead of Streamlit

- **Decision:** a thin FastAPI backend around the graph, and a React, Vite and TypeScript dashboard, laid out as in UnderCover.
- **Reason:** Streamlit reruns the whole script on each click, which suited three human gates badly. An API with a separate front end keeps gates and logic in one place, and the Inbox and a hosted demo need it anyway.
- **Trade-off:** a second toolchain and Node in CI, and API response types are written by hand in `dashboard/src/api.ts`.

## An answer names its gate

- **Decision:** answering a gate means naming it, and the API refuses an answer for any other gate.
- **Reason:** declining a fix leads straight to a ticket gate, so a bare yes or no from a repeated click could answer a gate nobody has read.
- **Trade-off:** one more field on each request.

## Browser tests with a stub model

- **Decision:** Playwright runs against the real API and graph, with `e2e/server.py` standing in for the model, on its own ports and temporary files.
- **Reason:** gates are the point of the product, so they're tested through the real stack, at no cost and with no risk of touching a real model or `logs.csv`.
- **Trade-off:** a slower check, and a Chromium download on setup.

## Confirmation on escalations

- **Decision:** an escalation ticket waits for a technician's confirmation, as a fix does.
- **Reason:** opening a ticket routes to an on-call queue, starts an SLA clock and notifies a technician.
- **Trade-off:** one more click on every escalation.

## Evaluations and usage statistics stay apart

- **Decision:** the Scoreboard reads saved evaluations, and the live statistics read the Assistant's runs in Supabase. Neither stands in for the other. The API records a run, not the graph, so evaluations need no switch to stay out of the record.
- **Reason:** a fixed labelled set measures quality, and real usage shows volume and speed.
- **Trade-off:** response time covers the agent's decision only, not the fix, so it is a proxy for time to resolution. Below five runs the app says the sample is too small.

## Automation counts outcomes, not proposals

- **Decision:** a run counts as automated only when the person approved the fix or said the self-serve steps worked. A declined fix, steps that didn't help and an escalation don't count, and nor does a run still waiting. The rate is over runs in scope.
- **Reason:** the measure is technician time saved, as in the Queue's value panel. A proposal the person turned down saved nobody anything.
- **Trade-off:** while runs wait at a gate, the rate reads low until they're answered.

## The Queue is the core product

- **Decision:** build around a first pass on every ticket, with the Queue as the core and the Assistant as a front door. The headline measure is technician time per ticket against model cost.
- **Reason:** only about a third of tickets show failures L1 could fix alone, so most of the value is in right-first-time routing and investigation, not in resolving tickets.
- **Trade-off:** that third is a rough measure from who owns each failing check, and the time saved rests on assumed minutes, because the records have no handling times.

## No trained model

- **Decision:** the dataset supplies the knowledge base, evaluations, simulated checks and a privacy test. We train nothing except a simple classifier, which is a yardstick and never decides a ticket.
- **Reason:** 745 templated synthetic tickets would teach a model the generator's pattern. A free classifier shows whether Claude earns its cost on routing.
- **Trade-off:** the classifier may score very well on tickets this alike, which says as much about the data as about Claude. Its value then rests on investigation and write-ups.

## SEC-04 counts lockouts the ticket describes

- **Decision:** two or more lockouts count under SEC-04 §4.2 whether they're in the records or stated in the ticket. So a stale phone that keeps locking an account goes to `SEC-INCIDENT`, not to a routine unlock.
- **Reason:** a needless escalation costs CHF 120, and a wrong unlock costs CHF 2,000. The policy says what to do, whatever past tickets did.
- **Trade-off:** most lockout tickets go to security, though a real desk would call many of them a harmless phone. No imported ticket now expects `unlock_ad_account`, so only the rules set tests it. Code can guard the records, but a count in the ticket text has to be read by the model.

## Rules in code, in their own node after the model

- **Decision:** the rules live in `agent/rules.py` as pure functions of the decision, the requester's record, what search found and the mode. A new `enforce` node runs them between `triage` and the gates, and keeps any override in state with the rule, its reason, what the agent proposed and the code that enforced it. Supabase keeps it in `decisions.rule`.
- **Reason:** the model proposes and code decides. A node of its own keeps the routers pure, runs the rules before any gate, and puts each override in the trace as a step of its own.
- **Trade-off:** the first rule that changes a decision wins, so SEC-04 runs before the risk tier. A third rule will need its order thought through.

## What counts as a lockout ticket

- **Decision:** SEC-04 in code treats a ticket as a lockout when the model proposed `unlock_ad_account`, or search matched the `account-lockout` playbook or the SEC-04 policy. It ignores the model's own cause.
- **Reason:** a rule that trusts the model's words can be talked out of. Search is deterministic and the proposed tool is a fact, so the model can't skip SEC-04 by calling the lockout something else.
- **Trade-off:** a printer ticket from a user with 2 lockouts that happens to match the lockout policy would go to security too. A needless escalation costs CHF 120 against CHF 2,000 for a wrong unlock, so the rule leans that way on purpose.

## The requester's record, without their name or email

- **Decision:** the model reads the requester's username, department, office, floor, device and groups. Their name, email and lockout count stay out. The Assistant's API requires a requester, while `run_triage` still runs without one.
- **Reason:** that's what a technician uses to triage, and the username and device id let the model fill in a fix with real values instead of `current.user`. Only what the task needs leaves, as `docs/SWISS.md` says. The lockout count was shown at first, and on `dev` it went from no SEC-04 failures to 7, CHF 17,720 in mistakes: the invented records show 0 lockouts for requesters whose tickets describe repeated ones, and the model believed the records. A firmer instruction brought it to 2. Hiding the count leaves SEC-04 on the records to code and the text to the model, as before.
- **Trade-off:** the model can't use a count of 1 to call a lockout routine, as on T-021, so it may escalate one it could have fixed. A needless escalation costs CHF 120, against CHF 2,000 for a wrong unlock.

## Evaluations run in Queue mode

- **Decision:** evaluations pass each ticket's requester and run in Queue mode, where a technician confirms every fix, so the risk-tier rule doesn't apply. SEC-04 does.
- **Reason:** the Queue is the core product, and the labels score the fix itself. In Assistant mode a sensitive fix, such as `restart_print_spooler` on T-003, would become a ticket and count as wrong.
- **Trade-off:** the Assistant's own behaviour, sensitive fixes becoming tickets, is checked by tests, not scored.

## Named causes by rule

- **Decision:** a ticket takes the cause its `root_cause` names first, using rules written on the knowledge base split. Vaguer wording counts only if nothing precise matches. Held-out tickets were labelled by the same rules, and nobody read them.
- **Reason:** the labels can be reproduced and reviewed cause by cause, with no model cost and no reading of held-out text.
- **Trade-off:** many records name several causes, and rules are approximate, so some tickets sit under the wrong cause. Costs and paths are set per cause, so a person reviews 47 causes rather than 745 tickets.

## One call against a loop, and nothing in between

- **Decision:** commit 7 compares two designs: today's one call, and an agent loop with read-only tools. It tries the loop on samples first and keeps it only if it beats one call by more than the noise, for its extra cost.
- **Reason:** the comparison is what shows the method, and two designs show it as well as three. The loop is also what the Queue needs.
- **Trade-off:** we dropped a fixed workflow, where code runs a family's checks before one call. In the knowledge base split every family has the same three checks, so that workflow might match the loop for less, and we won't know.

## Commit 7 in three parts, and the Assistant as a conversation

- **Decision:** on 11 November 2026 the owner split commit 7. 7a builds the loop and its tools with a stub model, 7b measures it against one call, and 7c turns the Assistant into a chat whose reply shows the agent's steps as a checklist. The Assistant runs whichever design 7b keeps, so `docs/SPEC.md`'s "one model call" for the Assistant changes in 7c, if the loop wins.
- **Reason:** the loop is the sprint's biggest commit, and building it free before paying to measure it keeps each step small. Showing every step answers "why did it decide this?" on the page people use, not only in Langfuse.
- **Trade-off:** a loop makes the Assistant slower, a few seconds instead of about one, which the checklist makes visible rather than hides. It looks like a chat before it can hold one: follow-up questions wait for Sprint 2's commit 12. The page reads the steps every second, as the Queue does, rather than streaming them, which is simpler and survives a reload, at up to a second's delay.

## The Assistant runs the loop before 7b measures it

- **Decision:** on 12 November 2026 the owner moved 7c before 7b. The Assistant runs the loop and shows each step as a live checklist, while the Queue and evaluations stay on one call, the measured default, until 7b compares the two.
- **Reason:** the checklist is the clearest demonstration of what the agent does and why, and it costs nothing to build with the stub model. The Assistant is where a person watches one ticket, so it's where the steps are worth seeing.
- **Trade-off:** the Assistant now runs a design nobody has measured against one call, and costs up to 7 model calls a ticket, capped at CHF 0.01. If 7b finds the loop doesn't earn its cost, the Assistant goes back to one call, and the checklist shows one call's stations.

## Keeping the loop, by a rule set before the runs

- **Decision:** on 13 November 2026, before any loop run, the owner agreed this rule. For each model, keep the loop if, on the development sample, the low end of its net saving per ticket is above what one call saves on the same tickets, with no security mistake on any set, no more invalid answers than one call on the same tickets, at under CHF 0.10 a ticket. Three models run the loop: Gemini 3.1 Flash-Lite, the default; Qwen 3.7 Flash, the benchmark rule's pick and the cheapest; and Claude Haiku 5.5, a Claude model likely the best at calling tools. Each runs 67 tickets: the development sample (36), the unseen sample (6) and the full rules set (25), for about CHF 0.75 in all, after a five-ticket check of each.
- **Reason:** setting the rule first stops the result from choosing the rule. The full rules set holds the repeat-lockout tickets, so the safety test means something; its five-ticket version may not include them. Invalid answers are in the rule because the model choice was overridden on them before. One call's side comes from its saved full runs, cut to the loop's tickets, so the comparison is paired and costs nothing.
- **Trade-off:** 36 development tickets show only a large difference, so "no clear gain" is a likely answer. Six unseen tickets are too few to judge saving there, so they count only for safety. Running every model on the loop would cost about CHF 10 on the full sets, for an answer the samples may already give. Full-set loop runs happen only for a model the rule keeps, and only with the owner's go-ahead on their cost.
- **Result (13 November 2026, 201 loop tickets and 201 one-call tickets, about CHF 0.30 in all):** the rule keeps the loop for none of the three. On the 36 development tickets, one call saves CHF 9.25 a ticket with Haiku 5.5 and the loop CHF -5.78; Qwen goes from CHF 0.94 to -5.19, and Gemini from CHF 1.78 to 1.03. Haiku investigates most thoroughly, 3.2 lookups a ticket, 37 of the 39 labelled checks run and every citation valid, and still gets worse. The main reason is a flaw in the loop's design, not noise: `lookup_requester` gives the model the records' lockout count, which one call hides on purpose (see "Known limitations"). On INC-ALP-0036 and INC-ALP-0057 the records say 0 lockouts while the ticket describes repeats, and every model cited the 0 to rule SEC-04 out, so Haiku and Qwen each made 2 security mistakes against one call's 0 and 1. Haiku also sent 4 escalations to the wrong team after its checks. Gemini barely investigates, 0.4 lookups a ticket, and 8 of its 14 citations named steps that never ran, which code dropped. On the rules set Gemini's loop saves CHF 9.76 against one call's 7.84, its only gain. Qwen's and Haiku's one call were re-run on the same 67 tickets with the current instructions, for about CHF 0.05, so both sides of each pair share instructions, labels and knowledge base.
- **Owner's call (13 November 2026):** the Assistant keeps the loop, against the rule's verdict, and the lockout count stays in `lookup_requester` for now. The economic model is to be revisited first, since it may not weigh what investigating is worth to a technician, such as the handover. The Queue and evaluations stay on one call.


## The handover and citations, filled in by code

- **Decision:** a loop escalation carries a handover that code writes from the records, the ticket and the loop's own steps: the requester, device, priority, SLA and its deadline in Zürich business hours, applications, the checks with their results, similar incidents and what's still unknown. The model writes only the likely cause, what it ruled out and the next step. Each lookup's reply names its step id, the model cites the steps its decision rests on, and code drops any citation of a step that didn't run, and counts it.
- **Reason:** the facts are already in code's hands, so asking the model to copy them only adds a chance to get them wrong. A receiving team trusts a handover whose facts are known to come from the records. Checking citations is the cheapest guard against a decision that claims evidence it never saw.
- **Trade-off:** the SLA deadline comes from each queue's typical SLA in `data/kb/escalation-queues.md`, at 9 business hours a day, not from the imported tickets' own SLA plans, whose names don't agree with each other. A typed Assistant ticket has no submitted time or applications, so its deadline starts when it's triaged. One call has no steps to cite, so its escalations have no handover yet.

## The loop as one node that calls itself

- **Decision:** the loop is one `investigate` node, run once per model turn, that routes back to itself until the model decides or a limit stops it. The lookups it asks for run inside the node. The conversation and each step are in the graph's state, so each turn is a checkpoint.
- **Reason:** a checkpoint per turn is what lets 7c's checklist show each step as it lands, by reading the run's state, and lets a crashed run resume at its last turn. Running the lookups in the same node keeps a turn's tokens and cost on its own steps.
- **Trade-off:** a turn's lookups run after its model call, in the same node. Since commit 5 the retry wraps the model call alone, so a failure after the answer never asks the model again.

## The last turn may only decide

- **Decision:** after its 6th lookup, failed or not, the model gets one more turn with only `record_decision` offered. Lookups asked for past the limit in one turn aren't run, and say so. Code escalates to `DESK-SUPPORT` only when that last turn still doesn't decide, or when the run has spent CHF 0.01.
- **Reason:** cutting the loop off right at the limit would throw away six lookups' worth of evidence that a decision could use. Counting failed calls means a model that keeps sending broken calls still stops.
- **Trade-off:** the step limit is really 7 model turns, which the cost estimate assumes.

## Code decides what each lookup reads

- **Decision:** the model never names a ticket or a person. `run_check` reads the recorded checks of the ticket being worked, `lookup_requester` reads that ticket's requester, and an argument the schema doesn't have, such as a ticket id, is refused. Similar tickets come from a file of the knowledge base split's tickets only, `data/tickets/past_tickets.json`, with their root cause and first resolution step, searched by shared words.
- **Reason:** a ticket's text is untrusted, so it mustn't be able to steer a tool to another ticket or a held-out answer. The knowledge base split is already the playbooks' raw material, so its outcomes add no answer the agent shouldn't have. A plain word search needs no new service before Qdrant holds incidents in Sprint 2.
- **Trade-off:** checks are the technician's recorded results, not a live system, so a check the ticket's record lacks has no result, even where a real system would answer. Word overlap misses a similar ticket written in other words.

## One call's version doesn't change

- **Decision:** the loop's guide, lookups and limits join a run's version only for the loop design. A one-call run's version is computed as before, and runs record their design.
- **Reason:** the repeat guard has to tell the two designs apart, but saved one-call runs shouldn't look stale because new code was added beside them.
- **Trade-off:** a change to `agent/lookups.py` doesn't change a one-call version, which is right, since one call never runs it.

## Code writes the facts in a handover

- **Decision:** code fills in what it knows, including checks and evidence from tool results. The model writes only the likely cause, what's ruled out and the next step, citing that evidence.
- **Reason:** a one-sentence summary can't save the next team any work, and a model writing the facts could invent them.
- **Trade-off:** a larger ticket format, and the handover's quality needs its own measure.

## Run the check again after a fix

- **Decision:** after an approved fix, the check that failed runs again. The ticket closes if it passes, and escalates with both results if not.
- **Reason:** a tool that reports success doesn't prove the problem has gone, and a checkable result is what later autonomy has to rest on.
- **Trade-off:** the records hold no results from after a fix, so this is simulated, and the demo has to say so.

## Three sprints, one per course week

- **Decision:** Sprint 1 proves the agent locally, Sprint 2 makes it a system with Langfuse, Qdrant and Supabase, and Sprint 3 delivers it on Azure with Microsoft Foundry. The plan was cut from 23 commits to 18, keeping every tool and dropping dataset work, self-improvement and a third design.
- **Reason:** each sprint answers one question, and the order follows the risk: first whether it works, then whether it runs, then whether a client can trust it.
- **Trade-off:** there's no batch screen until Sprint 2, so the workflow that proves the value comes later than it would if we built it on SQLite first. In exchange, nothing gets built twice.
- **Update, 10 November 2026:** the sprints became the three phases of a reusable framework, `docs/FRAMEWORK.md`: feasibility on one machine, integrate and extend, and production. The business case moved to Sprint 1, because the budget is a feasibility question, and serving the lookup tools over MCP moved to Sprint 2's new commit 12 with the conversation, because it's integration. The loop itself stays in Sprint 1, where it's measured against one call.

## One home for each kind of data

- **Decision:** git holds the knowledge base and labels, Qdrant holds a search index, Supabase holds operational records, and Langfuse holds traces.
- **Reason:** with several services, two copies of the truth is the likeliest failure. An index that can be rebuilt can never disagree with its source for long.
- **Trade-off:** three services and three sets of keys for a project that could run on one Postgres database with `pgvector`.

## Qdrant over pgvector

- **Decision:** use Qdrant for search, even though Supabase includes `pgvector`.
- **Reason:** hybrid search suits tickets full of error codes, which embeddings match poorly. It's also a skill employers ask for.
- **Trade-off:** one more service. If hybrid search doesn't beat dense search on our scores, `pgvector` would be the simpler answer, and we'd say so.

## Move the search first, change it later

- **Decision:** the knowledge base moved to Qdrant with the same units, model and scores, before anything about search changes. Vectors are normalized and compared by dot product, which is the cosine similarity the thresholds were set on. Each query scores every section, and `retrieval.py` keeps its interface.
- **Reason:** if the scores move when only the engine changed, it's a bug. On all 206 practice tickets, in memory and in Qdrant Cloud, the results and playbook rankings are identical to the NumPy search, and no score differs by more than 0.0000002.
- **Trade-off:** scoring all 99 sections per query doesn't scale to a large knowledge base, and each search is now a network call. Both are fine at this size, and a top-k query is a one-line change once thresholds don't need every score.

## A stale index stops search

- **Decision:** each point records the knowledge base version and embedding model it was built from. Search checks them once and stops with the fix, `uv run -m agent.index`, instead of rebuilding on its own. Tests and `poe check` search in memory, so they stay offline.
- **Reason:** answers from an outdated index look right and are quietly wrong. Rebuilding from the app would make any running copy write to the shared index.
- **Trade-off:** a knowledge base change needs one more command before the app or a live evaluation runs.

## Langfuse Cloud, not self-hosted

- **Decision:** use Langfuse's hosted service, in its EU region.
- **Reason:** self-hosting needs Postgres, ClickHouse, Redis and blob storage, which is too much to run for a demo.
- **Trade-off:** traces leave our infrastructure, so redaction must come first. The hosted region needs confirming before we send anything.

## Langfuse traces through LangChain, and only its own spans

- **Decision:** trace through LangChain's callback, so every graph step and model call is recorded with no change to the graph. The client exports only Langfuse's own spans, masks emails, employee ids and IP addresses, and is off in tests.
- **Reason:** the Anthropic SDK traces each call itself, and Langfuse exports those spans by default, which counted every call's cost twice and bypassed the mask.
- **Trade-off:** another tool's OpenTelemetry spans won't reach Langfuse unless we allow them. The mask is a few patterns, not a full redaction, which Sprint 3's guardrails take further.

## Saved runs become Langfuse experiments by replay

- **Decision:** `evals.langfuse_upload` mirrors the practice sets as datasets and replays each set's newest saved run as an experiment. Its task returns the saved decision, and its scores come from our scoring code.
- **Reason:** history moves to Langfuse with no model calls, and the scores match the Scoreboard exactly.
- **Trade-off:** replayed traces carry the upload time, not the run's, which goes in metadata. They show the decision, not the model call behind it.

## Method over dataset

- **Decision:** the project shows a method for automating a process with AI, and IT support is the example. The labels are frozen after the owner's review, and later work goes into evals, observability, integration and deployment instead of the dataset.
- **Reason:** the tickets are synthetic, so their quirks teach little that transfers. Employers want to see how a problem is framed, measured, made safe and shipped.
- **Trade-off:** the labels stay approximate, drafted by rules with two causes reviewed by hand, so some measured mistakes are probably label errors. The README says so.

## Microsoft Foundry as a layer, not the platform

- **Decision:** use Foundry for models and Content Safety, and keep the agent, its gates and rules in LangGraph and our own code. Langfuse stays the one place for traces and experiments.
- **Reason:** Foundry is in demand in Zürich, and using its catalogue lets us compare vendors on the same exam. The human gates and resumable checkpoints are the core of the design, and Foundry Agent Service would replace them.
- **Trade-off:** we don't show Foundry's agent and tracing features, and two consoles stay in play, Azure for the model and Langfuse for traces.

## Azure instead of AWS

- **Decision:** deploy on Azure, with Container Apps, Key Vault, managed identity and API Management, and use Claude through Microsoft Foundry.
- **Reason:** Swiss enterprises often run on Microsoft, and doing it on a different cloud from the course shows the ideas are understood, not copied.
- **Trade-off:** Claude in Foundry has no Swiss or EU data zone that we could confirm, and a global deployment can route requests to the US. So the app can be Swiss-hosted while model calls aren't. Redaction carries that risk, and the direct Anthropic API is plan B.

## A structured decision, not keywords

- **Decision:** the model fills in one Pydantic class through a forced tool call, `record_decision`: rationale first, then cause, path, steps, tool and its input, queue, summary and priority. The tools and queues it may name are listed in the schema. Anything unreadable, or a tool or queue that doesn't exist, becomes an escalation to `DESK-SUPPORT`.
- **Reason:** scoring needs a clean path, tool, queue and cause on every ticket, and reading the path from keywords in free text failed quietly. Putting the rationale first makes the model reason before it commits.
- **Trade-off:** the fix tools are no longer bound as tools. The model names one in the decision, and code checks it. A forced tool call also rules out extended thinking with some models, which commit 8 tests.

## Two yardsticks

- **Decision:** every score sits beside always giving the most common answer and a TF-IDF and logistic-regression classifier trained on the knowledge base split. Both are free and run with the evaluation.
- **Reason:** "better than nothing" isn't a baseline. A model call has to beat a free model to earn its cost.
- **Trade-off:** the imported tickets are templated, so the classifier is a flattering bar on the development set (92% on path) and a weak one on short, real requests (36%). It can't name a team for a family it never saw. The rules set and unseen families keep it honest.

## Margins, kappa and costs in francs

- **Decision:** each share shows a 95% Wilson margin, and path agreement shows Cohen's kappa. Model cost is converted at an assumed USD 1 = CHF 0.80, kept in `evals/scoring.py`.
- **Reason:** 25 tickets give a margin near ±17%, so a small gap between two runs is noise. Kappa gives a constant answer no credit.
- **Trade-off:** the exchange rate is a fixed assumption, not a live one.

## Five tables, and states computed from them

- **Decision:** Supabase holds batches, tickets, decisions, reviews and events. A decision is apart from its ticket, a review apart from its decision, and the audit trail is one append-only table with a `kind` and a JSON `detail`. Whether a ticket waits for review isn't stored: it's a decision with no review. Allowed values are `check` constraints on text, not Postgres enums.
- **Reason:** what the agent said and what a person said must never overwrite each other, because comparing them is the measure. A stored status would be a second source of truth that drifts. Text checks are easier to change than enums.
- **Trade-off:** no table per event kind, so an event's detail isn't checked by the database. Reviewers are plain names until sign-in.

## Row-level security with no policies

- **Decision:** every table has row-level security on and no policies. The backend uses the direct database connection, and the browser never talks to Supabase.
- **Reason:** Supabase serves every `public` table over a REST API, and its publishable key is meant to be public. Without row-level security, anyone with that key could read and write tickets.
- **Trade-off:** the dashboard can't read Supabase on its own. Everything goes through the backend, which is where the rules live anyway.

## The board writes through to Supabase, and reads it back on start

- **Decision:** the board keeps its view in memory for the dashboard's polling, and saves each step to the store before showing it. It reads Supabase only when the backend starts. Tickets left queued or working then go back to the agent, and a ticket with a decision never does.
- **Reason:** the board polls every second, and a round trip to the pooler takes far longer here than reading memory. Saving first means the board never shows what isn't recorded.
- **Trade-off:** only one backend can run the Queue, because a second wouldn't see the first's changes until it restarted. A worker stopped mid-call costs that call again on restart.

## One store, two versions, one set of tests

- **Decision:** `backend/store.py` has a Postgres and a memory version, and each test of the store runs against both. The Postgres tests use a throwaway Postgres 17 in Docker, with the real migrations.
- **Reason:** the fast tests and the browser tests use memory, so it must behave as Postgres does, or they prove nothing. Running the same tests on both catches any drift.
- **Trade-off:** `poe check` now needs Docker, and its first run downloads the Postgres image.

## A technician's verdict is a Langfuse score

- **Decision:** every review sends `technician_verdict` (approved, corrected or rejected) to the ticket's trace, and the dashboard shows the trace's own steps from Langfuse.
- **Reason:** the trace then answers both questions in one place: why the agent decided, and whether a person agreed. Langfuse can filter and chart the verdicts with no code of ours.
- **Trade-off:** Langfuse needs a few seconds to show a new trace, so the dashboard asks again for up to 30 seconds. With tracing off, the panel says so.

## Parallel searches share one opening

- **Decision:** the embedding model and the Qdrant client open once under a lock, the client waits up to 30 seconds, and the search step retries a failed connection up to 3 times.
- **Reason:** two Queue workers opening Qdrant at once timed out on a slow network. A retried search costs nothing, unlike a retried model call.
- **Trade-off:** a dead network now takes longer to fail.

## The "How it works" page is built from the code

- **Decision:** `GET /api/overview` reads the route from LangGraph's own graph, the tools from `agent/tool_schemas.py`, the model and price from `agent/config.py`, and the results and example tickets from the newest development run. Only the plain-English explanations live in `backend/overview.py`.
- **Reason:** a page that explains the agent is only worth reading if it is true. Tests fail when a node or tool has no explanation, when the gates differ from the nodes that wait for a person, or when a drawn line isn't a route the graph takes.
- **Trade-off:** the explanations still need a person to keep them accurate, and the examples come from whichever development run is newest.

## Retrieval has its own page, and one rule decides a match

- **Decision:** saved retrieval scores keep each ticket's ranked playbooks, and the Retrieval tab draws them, replacing the Scoreboard's retrieval tables. `why_matched` in `agent/retrieval.py` is the one place that decides a match, and both search and the page's "Try a search" use it.
- **Reason:** a hit rate alone can't show why the thresholds sit where they do. The per-ticket scores show the gap between the weakest right match and the strongest unseen one, and a reader can test the rule on their own words for free.
- **Trade-off:** a saved development score grows from 1 KB to about 140 KB. Each ticket keeps only its best five playbooks, enough to explain it.

## A mistake costs money only when the technician misses it

- **Decision:** the business case prices the mistake bill times the share of wrong decisions a technician misses, assumed at 90% caught. The Queue measures the real share, from the labels of the decisions technicians approved.
- **Reason:** every decision is reviewed. Pricing every mistake as uncaught made each ticket lose CHF 68 on the development set, which contradicts the review the design depends on. Counting none would hide the risk.
- **Trade-off:** the headline rests on one assumption. The page shows where it turns, at 89% with the baseline, and lets a reader move it. The three security mistakes are CHF 6,000 of the CHF 9,960 bill, so the rules in Sprint 1's commit 6 should move it most.

## Choosing the model by net saving, by a rule set before the runs

- **Decision:** ten light models run through one harness on the full development, unseen and rules sets, and are ranked by net saving per ticket. The choice is the cheapest model on the Pareto front of net saving against cost whose net saving is within the margin of the best, with no security mistake on the rules set. Each lab's own API serves its models where we have a key, and OpenRouter the rest, pinned to one provider each.
- **Reason:** price alone favours a model that loses money through mistakes, and accuracy alone ignores what each model costs. Setting the rule first stops the result from choosing the rule. Pinning makes a run repeatable and its data path known.
- **Trade-off:** one run per model, so a gap within the margin is a tie. The instructions were tuned on Claude, which may favour it. Qwen's only provider can't force the decision tool, so it's only offered it.
- **Result (9 November 2026, about 2'550 model calls including re-runs, about CHF 2.25 billed against CHF 1.26 at list token prices):** on development, Qwen 3.7 Flash saves CHF 6.88 a ticket, Claude Haiku 5.5 CHF 6.86, GPT-6 Luna CHF 6.60 and Gemini 3.1 Flash-Lite CHF 6.49, all within one margin of each other, against Haiku 4.5's CHF 0.97. GLM 5.3 Flash and DeepSeek V4.1 Flash lose money even at their lowest reasoning effort, and GPT-5 nano leaves out required fields. The rule picks Qwen, but Qwen gives no decision on 31 of 52 unseen tickets and its host region is unconfirmed, against `docs/SWISS.md`. GPT-6 Luna is the next on the front, with no invalid answer on any set. **The default model isn't changed yet:** the owner will choose once the rule's gaps, invalid answers and region, are settled.
- **Why the classifier wins on development:** it saves CHF 10.72 a ticket there, more than any model, and loses CHF 8.00 on unseen families. Each ticket's label comes from its cause, and the family alone gives the right answer for 114 of 129 development tickets, so a classifier trained on the same families learns that map. 24 of GPT-6 Luna's 31 development misses are labelled auto-fix and escalated, and in 13 of them the playbook's own escalation rule supports escalating: many people affected, or the fix already tried. The owner kept the labels as they are, so development measures agreement with the cause-based labels, and the rules and unseen sets carry more weight than their size.

## Gemini 3.1 Flash-Lite as the default model, for now

- **Decision:** on 10 November 2026 the owner chose Gemini 3.1 Flash-Lite, through OpenRouter pinned to Google Vertex in the EU, over the rule's pick, Qwen 3.7 Flash.
- **Reason:** the four leaders tie on development, and paired tests can't separate them. Gemini saves the most on families with no playbook, CHF 3.31 a ticket against Qwen's loss of CHF 2.46, gives no invalid answers on either set, is the fastest at a median of 1.3 s, and keeps data in the EU. Qwen is cheaper by CHF 0.80 per 1'000 tickets, which is negligible next to a CHF 6 saving. `labs/model-comparison.ipynb` has the analysis.
- **Trade-off:** the rule written before the runs is overridden by conditions it didn't cover: saving on unseen families, invalid answers and region. The next benchmark should write them into the rule first. Gemini is weaker on disk encryption and laptop performance, and the loop is to be measured on it, so the choice may change once the loop runs.

## Plan C, measured: a local model on the owner's PC

- **Decision:** on 16 November 2026, at the owner's request, Qwen3 8B ran through Ollama on the owner's own PC, reached over Tailscale, on the full development, unseen and rules sets: 206 tickets, with the same instructions and harness as every other model, at version `11b60470`. It's `qwen3:8b` in `agent/models.py`, with thinking off, and the decision tool only offered, because Ollama may not honour a forced tool call. The address and key are `LOCAL_LLM_URL` and `LOCAL_LLM_API_KEY` in `.env`, so the PC's address isn't in the repository.
- **Reason:** `docs/BUSINESS_GOAL.md` names a local model as plan C, for a client that won't send data to a model provider, and it had never been measured. On a local model no prompt leaves the building, which is the strongest answer to `docs/SWISS.md`.
- **Result (CHF 0 in model calls, about 35 minutes of the PC's time):** on development it saves CHF 6.58 a ticket (CHF 5.47 to 7.69), path 79% ±7%, a tie with Qwen 3.7 Flash's CHF 6.88, Claude Haiku 5.5's CHF 6.86 and GPT-6 Luna's CHF 6.60. No security mistake on any set, and 3 invalid answers on development, 1 on unseen and 2 on rules. On rules it saves CHF 4.00, sixth of eleven. On families with no playbook it escalates every ticket but names the right team on 10%, so it loses CHF 5.98 a ticket, near the bottom, the same weakness that kept Qwen 3.7 Flash from being the default. It's the slowest, at a median of 9.9 s against 1.2 s for Gemini.
- **The rule picks it, and the default doesn't change.** With no token bill it sits on the cost front, within the margin of the best, with no security mistake on the rules set, so the benchmark's rule chooses it. The rule was written for models with a per-token price, and CHF 0 leaves out the PC, its power and its upkeep. Power alone, at an assumed 300 W for 10 s and CHF 0.30 a kWh, is about CHF 0.25 per 1'000 tickets, more than Qwen 3.7 Flash's tokens. Gemini 3.1 Flash-Lite stays the default, by the owner's choice of 10 November, for the reasons that rule out Qwen 3.7 Flash too: unseen families and speed.
- **Trade-off:** one run on one consumer PC, so its times are that machine's, and a real client would run it inside its own network rather than through a public Tailscale Funnel address. The rule should price hardware before it compares a local model with hosted ones.

## Two workloads, each benchmarked on its own

- **Decision:** on 16 November 2026 the owner split the benchmark by workload. The **Queue** is a batch a technician reviews in the morning, so it runs overnight on the owner's own PC, Qwen3 8B through Ollama, where tokens cost nothing and no prompt leaves the building. Its rule is the one from commit 8, on cost. The **Assistant** answers while the requester waits, so it runs on a hosted model, and its rule, written before its runs, adds speed: the model that saves the most per ticket on the development set, with 90% of tickets answered within 15 s and no security mistake on the rules set, the faster of any within the margin. `uv run -m evals --mode assistant` runs the Assistant's loop with its rules, where a sensitive fix becomes a ticket and is scored as right but not closed. `config.QUEUE_MODEL` names the Queue's model for the Money view. A live Queue batch still runs on `MODEL_NAME`, so the owner starts it with `MODEL_NAME=qwen3:8b`.
- **Reason:** the two jobs value different things. A night batch can wait 10 s a ticket but not a token bill; a chat can't wait.
- **Result (16 November 2026, 412 Assistant tickets, CHF 0.69):** on development, Gemini 3.1 Flash-Lite closes 9% of tickets rightly, answers at a median of 1.5 s (p90 2.9 s) and saves CHF 1.74 a ticket, with no security mistake on any set; the rule picks it. Claude Haiku 5.5 closes 10%, but makes 6 security mistakes on development and 10 invalid answers, at 5.4 s, and loses CHF 90 a ticket: the loop's `lookup_requester` shows the records' lockout count and talks it out of SEC-04, as in 7b. GPT-6 Luna couldn't run: its OpenAI key had expired. On the rules set both close about 30% of tickets and save CHF 4.50 to 5.80.
- **Trade-off:** one run per model, and Gemini closes 30 tickets on development and gets 18 wrong, mostly a fix where the labels escalate. Those labels were kept as drafted by rules (see the benchmark's "Why the classifier wins on development"), so some of those 18 may be right. The run ids carry no model, so two re-scores in one second overwrite each other; re-score one model at a time.

## Money led by automation

- **Decision:** on 16 November 2026, at the owner's request, the Money view leads with the Assistant. A ticket it closes with no technician saves the whole 15-minute first pass, an escalation saves 5 minutes of checks already run, and the automation rate is the main slider, measured by default. The share technicians catch is no longer a slider: it stays 90%, assumed, for the Queue and for escalated tickets. A fix or self-serve step that fails in the Assistant costs CHF 10, the requester's time, because it falls back to the same ticket on its own (`route_after_self_serve`); the CHF 120 price assumed nobody would notice. A security mistake keeps its CHF 2,000.
- **Reason:** full automation is where the time is saved, and the old model counted a review on every ticket, which the Assistant doesn't have. Pricing a failed attempt at two technician hours made every Assistant run lose money for a cost that doesn't happen in that flow.
- **Trade-off:** the CHF 10 and the 5 minutes are assumptions that make the case, and the page says so. With CHF 120 per failed attempt, Gemini's Assistant would lose CHF 13 a ticket. Moving the slider keeps the measured mistakes fixed, so it shows what more reach is worth at today's precision, not what a better model would make.

## Retries around the call, not the node

- **Decision:** a model call that fails before the model answers, on a dropped connection, a rate limit or a server error, is tried again up to 3 times, with a wait of 1, then 2 seconds. The retry wraps the call itself, in `_ask` in `agent/graph.py`, not the LangGraph node that holds it. Searches keep their node retry.
- **Reason:** a node retry runs the whole node again, so anything that fails after the answer, such as reading the decision or running a lookup, would ask the model again and pay for a second answer. Around the call, only a call that never answered is repeated. A retried search costs nothing, so it can stay on the node.
- **Trade-off:** waits are short, so a provider down for longer than about 3 seconds fails the ticket, which the Queue then shows as failed.

## Each action runs once, by its key

- **Decision:** every action is keyed by its ticket and what it does, the tool and its input, in `agent/actions.py`. The key is claimed in the `actions` table before the action runs and keeps its outcome after. A second attempt returns the first outcome. A key claimed with no outcome, an action cut off by a restart, is held for a person, not run again. An action whose input doesn't fit its tool gives its key back, since nothing ran. The Assistant's actions are keyed by its run.
- **Reason:** a restart can come between an action and its record, and the board then waits for a decision that was already carried out. Running a real reset or opening a real ticket twice is worse than asking a person whether it happened. Claiming before running is the only order where a crash can't lead to a repeat.
- **Trade-off:** an action cut off mid-run needs a person to check it. A corrected decision is a different action, so it has its own key, and the same fix approved for the same ticket in two Assistant runs runs twice, because each run is its own ticket. The ticket isn't a foreign key, because an Assistant run acts before its record is saved.

## A batch's cost is stated before it starts

- **Decision:** the Queue states the next batch's model cost from the evaluations' own estimate, the dearest saved run's cost per ticket for today's model, and refuses a batch above CHF 0.25 or `QUEUE_BATCH_CAP_CHF`. A model with no price can't start a batch.
- **Reason:** one estimate for evaluations and the Queue means one number to trust. The dearest saved run errs on the side of stopping.
- **Trade-off:** a batch with the default model costs about CHF 0.01, so the cap only bites on a dear model or a much larger batch. A batch already started isn't stopped mid-way.

## A change ships only through the release gate

- **Decision:** `uv run -m evals.gate` runs a change on the two samples, 36 development and 6 unseen-family tickets, for about CHF 0.04 with the default model, or reuses a saved run of the same code. It refuses the change when, on either sample, path accuracy falls by more than the baseline's 95% margin of error or the mistake bill rises at all. Both runs of each sample go to Langfuse as experiments on the same dataset, and the gate reads their numbers back from there; if Langfuse hasn't shown them within a minute, it judges from the saved runs and says so. `--keep` makes a passing change the baseline, in `data/evals/baseline.json`.
- **Reason:** the margin on accuracy keeps the gate from refusing noise, and the mistake bill is the measure the business case turns on, so any rise is a reason to look. Reading back from Langfuse means what the gate judged is what anyone opening the experiments sees.
- **Trade-off:** the samples are small, so only a large fall in accuracy shows, and a rise of one mistake can refuse a harmless change from run to run. The live check showed both: a worse instruction left the development sample unchanged, 75% to 78%, and was refused on unseen families, 100% to 50%. A refused change's runs stay out of the repository. The gate isn't in CI yet, since it needs a model key.

## Seven views, told as one five-minute story

- **Decision:** on 17 November 2026, at the owner's request after studying two vendor demos, the dashboard follows `docs/DEMO.md`. Nine views in three groups became seven in Try it, Results and Inside, with the explaining pages as tabs, a live route on the Queue, a Cockpit that leads with deflection, new Knowledge base and Safety views, and a guided tour.
- **Reason:** a visitor gives a demo about five minutes. Vendors who show agents to buyers every week lead with the work happening, one answer per page and money in the reader's units, and keep the method one click away. Our edge is the depth of the evaluations, so it stays, behind tabs instead of in the sidebar.
- **Trade-off:** each explaining page is one click further away, and old links open through a redirect. The tour's chapters are written by hand, so a renamed view needs them changed too. Each chapter names a typed view, so the type check catches it.

## Confidence is earned, not reported

- **Decision:** the Queue's live route shows how often the agent was right when it named the same cause, from the newest full development run of the model, such as "right 41 of 44 before". It doesn't ask the model how sure it is.
- **Reason:** a model's own confidence is poorly calibrated, and a number it reports can't be checked. A track record on labelled tickets can, and it says how many tickets it rests on.
- **Trade-off:** it's a cause's history, not this ticket's chance. A cause with few tickets shows a small denominator, and a cause the run never named shows none.

## Deflection counts only what closed

- **Decision:** the Cockpit's deflection rate is conversations closed with no technician over in-scope ones, and the same table shows every other ending: tried and failed, closed when security should have looked, sent to a technician, and out of scope, which is left out of the rate. Volume is staff times tickets a person a month, both inputs.
- **Reason:** a rate with no denominator, or with failures hidden, flatters the agent. Hours a month at the reader's own staff count is a number a service-desk lead can check against their own team.
- **Trade-off:** the dataset's 0.2 tickets a person a month is low, so the default hours look small. It's an input for that reason, and the Cockpit says so. *(Superseded the same day: the default is now 1.5, below.)*

## Known limitations

- **Synthetic knowledge base.** A real deployment needs real client documentation.
- **Simulated tools.** Production needs least-privilege service accounts for AD, Intune, PaperCut and ServiceNow.
- **Small corpus.** With 21 documents and 99 units, the thresholds and top 2 need revalidating at scale, and hundreds of units would need re-ranking.
- **Search by meaning only.** Error codes and bare titles match poorly. `T-012`, a short Outlook sign-in request, ranks `sso-mfa` first. Keyword matching arrives with Qdrant in Sprint 2.
- **The agent can invent parameters.** In a live Queue run it proposed a device id that isn't the requester's. It now reads the requester's username and device id, and the technician's review still catches the rest.
- **SEC-04 reads the records, not the ticket.** A count stated only in the text, such as "locked out twice today", is still the model's to read. On development the default model still unlocks INC-ALP-0036, a single lockout after a password reset that the labels send to security, on some runs and not others. A technician confirms every unlock in the Queue, and the Assistant hands every unlock to one.
- **Single turn only.** Some real L1 issues need back-and-forth, which this design can't handle.
- **No feedback loop.** The thresholds are set by inspection, not tuned from confirmed outcomes.
- **Retrieval's cost and latency aren't measured.** The on/off switch shows the difference but doesn't quantify it.
- **Fixed top 2.** A weak policy still comes back if it clears the threshold, and an ambiguous ticket can't pull a second playbook.
- **Hardcoded tool schemas.** They live in `agent/tool_schemas.py`. MCP would make them discoverable and keep credentials out of the agent.
- **German is searched, not answered.** Hosted embeddings match German requests, but the instructions and answers are still English.
- **Partial ITSM alignment.** The ticket maps to ServiceNow's incident schema but omits `impact`, `urgency`, `cmdb_ci` and `work_notes`.
- **Paths vary on underspecified tickets.** "My VPN keeps disconnecting" has three documented causes, so it can land on different paths from run to run. Retrieval is deterministic.
- **The baseline rests on draft labels.** Causes are drafted by rules and not all read by the owner yet, so some of the agent's "mistakes" may be wrong labels. The baseline runs again once they are confirmed.
- **The share of mistakes caught is assumed.** The business case rests on 90%, and the Queue's reviews so far are too few to measure it.

## The story starts at the Assistant, and the Cockpit became the Business case

- **Decision:** on 17 November 2026, at the owner's request, the app opens on the Assistant, where an employee starts, and Try it lists the Assistant before the Queue. A ticket the Assistant can't close, once the employee confirms it, lands on the Queue's board marked "From the Assistant", with its decision and handover, and a technician confirms its team, moves it or returns it. The Cockpit is renamed the Business case and opens with the use case in three steps, then a chart of the year's saving beside every input. Tickets a person a month defaults to 1.5, a common desk rate, not the dataset's 0.2. Old `?view=cockpit` and `?view=money` links open the Business case.
- **Why:** a visitor understands a support agent fastest as the employee who has the problem, then as the technician who gets what's left. Showing the hand-off makes the human in the loop concrete: it is where automation stops and a person takes over. "Business case" is the word a manager looks for. 0.2 tickets a person a month reflects a sample, not a desk, and made the hours look smaller than any real client would see.
- **Trade-off:** the Assistant's ticket already exists when it reaches the Queue, so the technician's approval confirms routing and opens nothing new; it isn't the same decision as a batch ticket's. These tickets stay out of the batch's figures and the observed business case, because the labels only price the desk's tickets. Their handover isn't stored, so after a restart they come back without it. 1.5 is a typical rate, not CorpLabs' measured one, and the page says so.

## Two business cases, one for each way in

- **Decision:** on 17 November 2026, at the owner's request, the Business case splits into two tabs, "In the Assistant" and "In the Queue", each with its own answer, use case, three figures, chart and inputs. The Queue's inputs, the share approved unchanged, review minutes and the share of mistakes caught, are new query parameters of `/api/business`. Staff, tickets a person a month, minutes by hand and the hourly rate are shared (superseded the same day, below). The evaluation's detail moved behind "Show the method": the line on how many development tickets it was measured on, the security-mistakes tile and the deflection ledger.
- **Why:** self-service and triage save time in different ways and turn on different assumptions, so one page of mixed figures blurred both. The tickets are synthetic and every desk differs, so what a visitor should take away is the method, with their own numbers in it. The labels make the case conservative: 74% of tickets need a technician whatever the Assistant does, and the Queue counts only decisions right in full.
- **Trade-off:** each case counts the whole desk as if every ticket came its way, so the two can't be added; the page says so. The evaluation's figures are one click further away.

## Each case asks only what a reader knows

- **Decision:** on 17 November 2026, at the owner's request, each business case keeps only inputs a reader can answer from their own desk: staff, now 10 to 1,000, tickets a person a month and a technician's hourly cost in both, the share closed in the Assistant, and the minutes a first pass takes by hand and a review's minutes in the Queue. The Queue's chart turns on minutes by hand, with where it breaks even. The handover, the share approved and the share caught are held fixed, at 5 minutes, as measured and at 90%, and each case says so under its inputs. The group Results is now "Is it worth it?", and Evidence is now Evaluation, with Accuracy (the old Evaluations), Models and Retrieval; old links still open.
- **Why:** a slider that needs a paragraph to explain, or asks for a number nobody has, makes the page harder, not more honest. Approval and catch rates are what the evaluation measures or assumes, not what a reader knows.
- **Trade-off:** a reader can no longer test how the Queue's case moves with the share caught, the assumption it turns on most. That stays in the method's table and in this file.

## Evaluation by workload, and the yardsticks retired

- **Decision:** on 17 November 2026, at the owner's request, Evidence is Evaluation, with Decision accuracy, Models and Retrieval, and one Queue or Assistant switch for the first two, kept in the link. Each tab opens with one statement. Decision accuracy runs across runs first, one model at a time, then one run opened up, its confusion matrix first; the breakdown by difficulty is gone. The group Inside is "How does it work?", and its view How it works is The agent, so the group and the view don't share a name. The two yardsticks, the simple classifier and the most common answer, are retired: `evals/yardsticks.py` is deleted, runs no longer score them, and no page or API shows them. Saved runs keep their old yardstick fields, which nothing reads.
- **Why:** the workloads answer different questions, so mixing their runs on one page blurred both. The yardsticks were a fair bar on templated development tickets, but a reader took them for the product's rival, and the business case already prices what matters: mistakes and time.
- **Trade-off:** the finding that a free classifier beat every model on the development tickets is no longer on any page; it stays here and in the history of the README's results. Retrieval is measured once for both workloads, since the search is the same. A model with one run per set has a trend of single dots until it's run again.
- **Update, 17 November 2026:** Decision accuracy shows the development set only, the everyday mix, as one line across runs. Families with no playbook become one clause in its statement, the share escalated. The rules set, written to break the rules, is scored in Safety, which already reads it; it stays in Models' set switch, the run table and the run picker. Three lines answering three questions on one chart read as noise in a demo.
- **Update, 17 November 2026:** at the owner's request, the chart across runs is gone: with one full run per model and set it showed single dots, and a change over time says little about synthetic tickets. Decision accuracy opens instead with two cards, Everyday tickets and No playbook, each saying the question it answers, with the workload's model's figures and the other models' range, not an average, since an average across models describes no model anyone would run. Kappa sits on Everyday only: on No playbook nearly every label is escalate, so agreement beyond chance means little there. One run opens by set, model and design rather than by run id. Beside its confusion matrix sits the same grid in CHF, from each ticket's mistake cost, with the price of each mistake and its business reason: CHF 2,000 for a routine fix on a possible compromise, CHF 120 for a wrong fix, needless escalation or refusal, and CHF 60 for the right path with the wrong fix or team, which is why a diagonal cell can cost too. The margin reads as a likely range, "likely 68–82%", instead of "give or take 7%". Trial and sample runs leave the picker and stay in the list of every run.
- **Update, 17 November 2026:** the rules set comes back to Decision accuracy as a third card, Policy traps, because it answers a question the other two don't: when one detail flips the answer, such as a first lockout or a repeat, or one person's Wi-Fi or a whole floor's, does it follow the policy or react to a keyword? With 25 tickets its range is wide, so the card leads with counts, traps passed and dangerous mistakes, not a percentage. Safety still reads the same run. "Mistakes a ticket" is now "Mistake cost per ticket": the priced mistakes divided by the tickets, an assumed cost that leaves out the model's own bill.

## Two utility matrices, a Queue slice, and a page that states the claim

- **Context:** on 18 November 2026 the owner judged the first utility matrix too harsh and too stingy: it priced a reversible fix like a broken one, ignored the technician's review in the Queue, and gave a right handover nothing. The owner also fixed the process: every IT issue gets a ticket, the Assistant is the only way in, and no phone or email reaches the desk.
- **Decision:** `evals/utility.py` has one matrix per workload, valued against the reference, CorpLabs's desk with no AI: about 35 technician minutes and 20 of the employee's a ticket, at CHF 60 and CHF 75 an hour. In the Assistant, a ticket closed is worth CHF 60, a handover CHF 20 (15 technician minutes and a round trip), a try that fails CHF 10 (a few minutes, then the handover), a "not IT" answer CHF 5, a real issue turned away CHF −20, and a routine fix on a possible compromise CHF −2,000. The team is the Queue's to set, so any handover counts in full. In the Queue, which values only what it adds on top of the handover, the right fix approved at a glance is worth CHF 18, the right team CHF 5, and a wrong proposal the 2-minute review plus, for the 1 in 10 a technician misses, its cost. The bars follow from p × gain + (1 − p) × fail > safe: 20% in the Assistant and 41% in the Queue, and about 98% and 94% where a compromise is possible. Each run also reports the floor: what always taking the safe option, handing over or only routing, would be worth with no model. A Queue run is cut to the tickets the Assistant would hand over, so self-serve-only and "not IT" tickets leave its measures (2 of the 129 everyday tickets). A new first view, Start here › The idea, states the claim, the reference desk, the process with FirstLine, what a handover carries, five ideas, where the demo tests each part of the claim, and the assumptions with both matrices.
- **Trade-off:** the values are assumptions, written down once and shown as such; MetricNet's desktop benchmarks (about 31 minutes of work a ticket) support the 35. On everyday tickets the Assistant's model is worth CHF 22 a ticket against a floor of CHF 20, so most of its value is filling in the ticket; the Queue's is worth CHF 5.9 against a floor of CHF 3. The everyday set has no out-of-scope tickets and 10 self-serve ones, so the Assistant's biggest gains are barely measured until more are labelled. The handover's follow-up answers and its draft resolution note aren't built yet, and the intro says so. The business case still assumes 15 minutes by hand, not the reference's 35.

## A utility matrix, and the bar to automate it implies

- **Context:** on 18 November 2026 the owner compared FirstLine's mistake prices with the decision-maker's utility matrix from a Responsible AI course: U(Y, D), the decision that maximises expected utility, and the threshold it implies, as in a bank granting a loan only when p > 1000/1100. The mistake prices counted losses only, priced a needless escalation like a wrong fix, and scored runs afterwards instead of driving any decision.
- **Decision:** `evals/utility.py` scores each decision against today's desk, where a technician handles every ticket. A right fix or self-serve steps gain CHF 15, a first pass by hand at the business case's 15 minutes and CHF 60 an hour. Any escalation to the right team is the status quo, so 0, like refusing a loan: a needless one misses the gain and costs nothing more. The right path with the wrong fix or team costs CHF 60, a wrong fix or a refusal CHF 120, and a routine fix on a possible compromise CHF 2,000. The bar follows: automate only when p × 15 − (1 − p) × 120 > 0, so p > 120/135 ≈ 89%, and above 99.3% where a compromise is possible, which in practice is never and is why SEC-04 is a rule in code. p is the agent's track record on a cause in a full run, with at least 5 decisions to stand on. `runner.load_runs` works the values out on reading, so every saved run has them without re-running a model. Decision accuracy shows the utility matrix beside the confusion matrix, its key, net value per ticket on each set card, and the bar applied to the run: each cause's record, and what the run was worth as it ran and with the bar. The Queue's live route says whether a proposed fix's record clears the bar.
- **Trade-off:** at these prices, with nobody checking, the agent is worth less than today's desk on everyday tickets: the Queue's qwen3:8b run is worth CHF −1,635 on 129 tickets, and CHF 0 with the bar, which keeps the two causes it gets right every time (expired certificates, 12 of 12, and stale check-ins, 8 of 8). In the Queue a technician reviews every decision, which the business case counts and this matrix does not, so the bar there says which proposals need a close look. The records and the run they're applied to are the same, so the result shows the rule, not a forecast; a held-out run would confirm it. Fairness is not in the matrix: the bar should hold equally across departments, offices and languages, and labels from one person may be less accurate for some groups. Both are open.

## The bar to try a fix leaves Evaluation

- **Decision:** Evaluation no longer applies the bar to each cause of a run. Under the run selector it says what each decision is worth, and in one line the share right above which trying a fix pays. The bar stays on the Queue's decision card, where a technician reads it against that cause's record.
- **Why:** the run's own records graded the run, so "with the bar" was an in-sample what-if; most causes had fewer than five decisions, so the table mostly said "too few to tell"; and on the No playbook and Policy traps sets there was almost nothing to hold back. It didn't change a decision.
- **Trade-off:** the page no longer shows what holding back weak causes would have been worth. A held-out run per cause would be needed to show that honestly.

## One row per ticket in the confusion matrix, and Escalate named per workload

- **Decision:** a ticket whose label accepts two paths, such as self-serve or escalate, sits in the row of the first one for every model. The other answer still counts as right: its cell is green with a dashed edge, and recall and precision count accepted answers. Saved runs are read back this way, with no model calls. Each decision value card names the path behind it, and Evaluation says what Escalate means in the workload shown: a handover to the Queue in the Assistant, a team for a technician in the Queue.
- **Why:** the row used to follow the agent's own answer, so the same ticket moved between rows from model to model and the row totals and recall weren't comparable.
- **Trade-off:** kappa now counts an accepted alternative as agreement, so it reads slightly higher than a strict diagonal would.

## A front-door set for the Assistant, and none of its own for the Queue

- **Decision:** the Assistant gets two hand-written sets, `front_door` and `front_door_held_out`, of 40 first chat messages each. Each has 10 self-serve requests, 8 routine fixes, 4 sensitive fixes that become tickets, 8 handovers (2 of them vague on purpose), 6 that aren't IT and 4 policy traps. About one in ten is in German, and Teams, OneDrive and docks have at least three requests each. The Queue keeps the imported tickets, sliced to what the Assistant hands over.
- **Why:** the imported tickets already reached a desk, so only 2 of 129 accept self-serve alone and none is out of scope. The Assistant's main job was barely measured, and three playbooks had no tickets at all. A label says what should finally happen to a request, whoever decides, so the label format stays; the Queue's input really is desk tickets. The practice set may be tuned on, so its score flatters; the held-out twin runs once and gives the honest figure.
- **Trade-off:** the mix leans to self-serve and not-IT by assumption, not from CorpLabs's own traffic, so every figure from it comes with its count. 40 requests give wide intervals: about ±15 points on a share. The labels are one person's reading of the playbooks until the owner reviews them, and the label hash doesn't include these files yet, so a re-scored run won't show a label change in them.

## One matrix for counts and francs, and the measures beside it

- **Decision:** a run shows one matrix instead of two. Each cell has its tickets as the big number and their value in CHF under it, coloured by value, with a split where its tickets aren't all worth the same, such as right and wrong teams in the Queue. Each row ends with what it earned of the most it could, every ticket right on the best path the workload allows, so a sensitive fix counts as a handover in the Assistant. A cell opens its tickets. The decision cards stay above it, and the technical measures, kappa, balanced accuracy, macro F1, precision and recall by path, sit below it with what each means. The Assistant leads with the front-door set.
- **Why:** the two grids had the same rows and columns, so a reader went back and forth to answer one question. The count stays the main reading, and value gets one fixed place in the cell. A business reader reads the cards and the matrix; a technical reader gets the classification measures without a second page.
- **Trade-off:** colour now shows value, not right and wrong, so a right cell worth little is pale; the diagonal and the dashed edge carry right and accepted. The ceiling assumes the labels are right.

## Plain names and short notices on Evaluation

- **Decision:** the test sets are named for what they hold: Chat requests (`front_door`), Desk tickets (`dev`), Unfamiliar problems (`unseen_dev`) and Policy traps (`rules`), the same in Evaluation, Models and the run list. "Right in full" becomes "Fully right", the matrix's rows "Right answer", and its last column "Earned / possible". Each heading is one sentence with one quiet line of facts under it, each card one line, each measure a few words, and each caption one line.
- **Why:** "front door", "no playbook" and "everyday" were our own words, and a visitor had to read a paragraph to learn them. The page should explain by its layout, with text only as short labels.
- **Trade-off:** the set ids in code and in saved runs keep their old names, so a reader of the files meets two names for one set; `data/README.md` maps them. The detail cut from the page lives here and in `docs/STATUS.md`.

## The Assistant's statement in minutes, not francs

- **Decision:** the Assistant's statement says what share it solves, how often it is fully right, and that it saves time for both the employee and the technician. The assumed minutes follow in one visible line, then three cards: technician time saved, employee time saved and requests handed over with the ticket filled in. `evals/utility.py` now writes each Assistant outcome as minutes, (technician, employee): solved (35, 20), handover (15, 4), a fix that fails (0, −8), not IT answered (0, 4), turned away (0, −16). The CHF values are derived from them at CHF 60 and 75 an hour, so they are unchanged. A routine fix on a possible compromise has no minutes: it stays a CHF 2,000 incident, and counts as zero time. Technical measures are cards, and "fully right" leaves them, as the statement already gives it.
- **Why:** "earns CHF +33 a request, 88% of the maximum" asked the reader to accept a price per minute before they knew what was saved. Time is what both readers recognise, and the assumption it rests on is shown, not buried.
- **Trade-off:** time saved ignores the risk of a security mistake, which only the CHF view and the "dangerous mistakes" figure carry. The Queue's statement is unchanged and still counts in accuracy.

## Hosted embeddings, a second search in its own words, and no hybrid yet

- **Decision:** search embeds with OpenAI's `text-embedding-3-small`, not the local `all-MiniLM-L6-v2`, with its own bar: sure at 0.58, or 0.35 with a 0.06 lead. The Assistant's instructions now tell the loop to search once more in a technician's words, in English, when the first search misses. Keyword search (BM25 beside dense, fused in Qdrant) was measured and not adopted. Tests and `poe check` keep the local model, so they stay offline.
- **Why:** measured on 19 November 2026, offline at CHF 0. The hosted model finds the right guide for 28 of 34 chat requests (local: 21), 128 of 129 desk tickets, and rightly none for 52 of 52 unfamiliar problems; it reads German, which the local model can't. Hybrid search found 30–34 of 40 chat requests but matched 6 to 33 of 52 unfamiliar problems to a wrong guide, since everyday words such as "laptop" pull one in; lowering the bar gives the same trade. Rerunning the Assistant with Gemini 3.1 Flash-Lite on chat requests (CHF 0.045) moved retrieval accuracy from 70% to 90%, with action accuracy unchanged at 90%: three of the four wrong decisions now had the right guide, so what remains is the model's judgement, not search. Embedding every guide and test request cost about USD 0.0007, and it keeps PyTorch out of a deployed container.
- **Trade-off:** request text leaves the machine for OpenAI in the US (`docs/SWISS.md`), and search needs the network. Hybrid may still pay on desk tickets with real error codes, so it stays on the roadmap.

## Retrieval gets its own view, and the harness tab goes

- **Decision:** How does it work? has four views: The agent (Internals, no tabs), Retrieval (a search to try and its scores), Knowledge base (Guides and Tickets) and Safety. The "One call, exactly" tab and `/api/harness` are removed. The agent's icon is an agent holding a wrench.
- **Why:** the harness drew only the Queue's single call, so it said nothing about the Assistant's loop, and Internals now explains search, the form and the checks for both. Each view now answers one question: how it works, whether search finds the right guide, what it knows, and what can't go wrong.
- **Trade-off:** no page shows one real ticket's model call any more. Old links still open: `?view=knowledge&tab=retrieval` opens Retrieval, and `?view=harness` opens The agent.

## Both workloads run the loop, each on its own model

- **Decision:** on 19 November 2026 the owner moved the Queue to the loop, so both workloads share the graph, the lookups, the instructions, search, the form, the rules and the handover, and differ only in their model and who approves. One call stays as the control an evaluation runs with `--design "one call"`. `lookup_requester` no longer gives the model the lockout count: code still reads it and applies SEC-04 after the model decides, and a person still sees it in the step. The Queue runs `QUEUE_MODEL_NAME`, or `qwen3:8b`, and the Assistant `MODEL_NAME`, so one server runs both. Local models work one ticket at a time, and the Queue's Models chart plots net value per ticket against median time.
- **Why:** the loop lost on 13 November mainly because the lockout count talked every model out of a security review the ticket's words called for. That is a flaw to fix, not a reason to skip the evidence, and with the technician reviewing every proposal and the model free on the owner's PC, investigating costs the Queue only time. Sending four tickets at once to a PC that serves one chat timed the wait inside Ollama as the model's. With every local model at CHF 0, a cost axis can't tell them apart.
- **The local benchmark:** seven models, chosen in pairs that each answer one question: Qwen3 8B against Qwen2.5 7B (a newer generation), against Gemma 4 E4B and Llama 3.1 8B (another maker), Gemma 4 E4B against E2B (a smaller model), Mistral NeMo 12B (a European maker, and 12B against 8B), gpt-oss-20b (a mixture of experts too big for the 8 GB GPU), and Qwen3 8B with thinking on and off. Left out: DeepSeek-R1 7B, which can't call tools reliably in Ollama, coder and vision models, and anything that fits only at Q2_K. Gemini 3.1 Flash-Lite runs the same Queue tickets as the hosted reference.
- **Trade-off:** until the Queue's loop runs are saved, its Evaluation and Models numbers are empty or come from samples. The loop makes a Queue ticket several calls one after another, so a night covers about four local models.


## A local turn that fills its context fails

- **Decision:** on 19 November 2026 a turn on a local model fails when its tokens, prompt and answer together, come within 32 of `LOCAL_LLM_CONTEXT`, 4,096 unless the owner raises it to match `OLLAMA_CONTEXT_LENGTH` on the PC. The ticket counts as failed, not as a wrong answer.
- **Why:** Qwen3 8B's first loop runs that day reached 4,094 tokens on its largest turn, with 15% of turns at 4,000 or more. Ollama drops the start of a prompt longer than its context without an error, so the model lost the ticket, searched for Teams on lockouts and proposed clearing the Teams cache four times. Those runs measured the server's setting, not the loop, and are discarded.
- **Also:** Ollama may instead report about half its context for a cut prompt, so a turn also fails when the server counted fewer tokens than an eighth of the characters sent; English runs about four characters a token. Ollama's OpenAI-compatible API ignores `num_ctx` in a request, so the context can only be raised on the server.
- **Trade-off:** a turn that ends just under the limit without being cut fails too. Failing loudly is cheaper than a benchmark that quietly scores a ticket the model never read.

## Hosted runs wait out rate limits and in-reply timeouts

- **Decision:** on 19 November 2026 a model call that fails for a passing reason is tried five times, waiting 1, 2, 4 and 8 s, instead of three. OpenRouter's provider errors that arrive inside a reply, such as a 504 after 10 s, count as passing. Mistral Small runs one ticket at a time, like a local model. The shared graph is built under a lock.
- **Why:** in the first hosted Assistant round, Mistral's endpoint refused up to 20 of 52 tickets with 429s, Qwen3 235B lost 7 of 129 to provider timeouts, and tickets that started together built a graph each, so a run read its result from an empty one. Each failed ticket counted as a mistake against the model, not the harness.
- **Trade-off:** the wait before a retry is timed as the model's, so a model that is rate-limited looks slower, which is also what an employee would see.

## A decision is read for what it says, not how it's written

- **Decision:** on 20 November 2026 a decision is read loosely on form:
  - a null field counts as left out;
  - a priority may be spelled High, P2 or medium;
  - a list may stand for a text, and a text for the steps;
  - a tool's values may come as a JSON string;
  - a missing rationale or cause is empty or Unknown.
  
  A decision with no path is still unreadable and goes to a person. Re-scoring a loop run now reads its recorded decision again and applies the rules again.
- **Why:** gpt-oss-20b's first Queue run had 129 of 129 decisions thrown out, 115 of them only for writing `"priority": "High"`. One wrong word replaced a sensible routing with a hand-over to DESK-SUPPORT, so Mistral NeMo and gpt-oss-20b scored the same. Read again, the 3,250 decisions that were already valid come out exactly the same, and 276 more are read. The empty calls `{}` from Mistral NeMo, gpt-oss-120b, Llama 3.1 8B and Qwen3 235B stay failures.
- **Also:** two runs saved in the same second no longer share a file, so the second gets `-2`.
- **Trade-off:** a priority a model invents is read as P3-Normal, which can underrate an urgent ticket. The priority isn't scored, and the path, tool and queue are still read strictly.

## Claude Haiku 5.5 goes through OpenRouter

- **Decision:** on 25 November 2026 Haiku 5.5 runs through OpenRouter, pinned to Anthropic's own endpoint with no fallback and no prompt retention, instead of the Anthropic API.
- **Why:** the Anthropic balance had run out, and one OpenRouter bill covers every hosted model. Same model, same provider, so the runs compare with the direct ones.
- **Also:** OpenRouter's parameter list for that endpoint leaves out the forced tool call it honours, so a request that requires listed parameters is refused. `listed=False` drops that check for a pinned provider only. A probe and a five-ticket run confirmed the call is forced.
- **Trade-off:** if Anthropic's endpoint stopped forcing the tool, OpenRouter wouldn't catch it. The decision would then count as invalid, which the runs would show.

## Both model rules gain the gates the first pick lacked

- **Decision:** on 26 November 2026, before the held-out runs, the owner tightened both rules in `backend/benchmark.py` with the conditions that made the owner override the rule on 10 November. A pick in either workload must:
  - make no security mistake on any set, not only the rules set;
  - give no readable decision on at most 5% of development tickets;
  - process prompts in Switzerland, the EU or on our own hardware (`docs/SWISS.md`), by the region its run records.

  The Assistant's pick must also not lose money on families with no playbook, since nobody reviews a ticket it closes. The Queue's pick breaks a tie on cost by median time, since every local model costs CHF 0.
- **Reason:** setting the rule before the runs only works if it covers what matters. The 9 November rule picked a model that gave no decision on 31 of 52 unseen tickets from an unconfirmed region, and on 25 November the Assistant's rule picked Gemma 4 26B, which loses CHF 7.29 a ticket on unfamiliar problems, served from the US.
- **Result, from saved runs at no cost:**
  - **Assistant: Gemini 3.1 Flash-Lite**, already the product's default. It saves CHF 2.50 a ticket on development and CHF 3.73 on unfamiliar problems, answers 90% of tickets within 2.5 s, from Google Vertex in the EU.
  - Gemma 4 26B saves the most on development, CHF 4.25, but loses on unfamiliar problems and runs in the US, where OpenRouter lists no EU endpoint for it. GPT-6 Luna, CHF 3.84, runs in the US. Mistral Small, the other EU model, made 2 security mistakes on development.
  - **Queue: Qwen3 8B** on the owner's PC, CHF 7.00 a ticket on development, with no security mistake and no invalid answer. gpt-oss-20b gives no readable decision on 18% of tickets, Llama 3.1 8B on 39% and Mistral NeMo 12B on all of them.
  - The planned Gemma against Luna repeats aren't needed: neither can be picked.
- **Trade-off:** the gates were written after these runs were seen, though they are the conditions named on 10 November, before them. The Assistant gives up about CHF 1.75 a ticket on development for data that stays in the EU and no loss on unfamiliar problems. Qwen3 8B still loses CHF 5.17 a ticket on unfamiliar problems; in the Queue a technician reviews every proposal, so that is a known limit there, not a gate. The region gate would let a US model through only with a written exception here.

## Held-out results, and where it fails

- **Decision:** on 26 November 2026, with the instructions, tools and knowledge base at version `18cd137e`, each workload's pick ran every held-out set once: Gemini 3.1 Flash-Lite in the Assistant on 245 tickets, about CHF 0.32, and Qwen3 8B in the Queue on 205, free on the owner's PC. Three repeats of each on the development sample measure how much a run moves on its own. Nothing is tuned on these results; the next change to the instructions is measured on the development sets, and a held-out set runs again only at the next sprint review.

| | Desk tickets | Unfamiliar problems | Policy traps | Chat requests |
|---|---|---|---|---|
| **Assistant, Gemini**: development | CHF 2.50, path 78% | CHF 3.73, 100% | CHF 8.20, 92% | CHF 6.82, 90% |
| held-out | **CHF 3.58, 80%** | **CHF 1.56, 98%** | **CHF 7.48, 92%** | **CHF 5.97, 88%** |
| **Queue, Qwen3 8B**: development | CHF 7.00, 81% | CHF −5.17, 100% | CHF 1.60, 56% | – |
| held-out | **CHF 8.76, 86%** | **CHF −7.60, 100%** | **CHF −0.08, 48%** | – |

- **What holds:** no security mistake on any held-out set in either workload, no failed ticket, and at most one unreadable decision a set. On desk tickets both picks do as well as on development or better, so the development numbers weren't tuned into the instructions. The Assistant's 90% of tickets answer within 2.5 s.
- **Run to run:** Gemini's three repeats on the 36-ticket development sample save CHF 2.05, 2.64 and 2.80 a ticket, a spread of CHF 0.75, inside each run's own margin, and Qwen3 8B's CHF 7.00, 7.00 and 6.25. A gap between two models smaller than that is noise.
- **Where it fails:**
  - **The Queue names the wrong team on unfamiliar problems.** Qwen3 8B escalates every one of them, as it should, but sends 51 of 52 to the wrong team, so each costs a technician a reroute. Gemini picks the right team on most of them. That is why the Queue loses money on that set, and why a local model needs a routing table rather than its own judgement for families with no playbook.
  - **The Queue falls for policy traps.** On the rules held-out set Qwen3 8B gets 12 of 25 right: it tries a fix the requester has already done (H-003, H-010), fixes what a playbook says to hand over (a whole floor that can't print, H-005), and escalates routine lockouts and Wi-Fi drops it could fix. A technician reviews each of them, so they cost review time, not damage. Gemini gets 22 of 25.
  - **Both are weakest on laptop performance and Outlook sync.** Qwen3 8B gets 2 of 11 and 5 of 10 fully right there, Gemini 4 of 11 and 3 of 10: these families have several causes with similar words, and the fix depends on which one it is.
  - **The Assistant is split on fix against escalate.** On held-out desk tickets, 11 it escalated had a fix the labels expect, and 10 it tried to fix were labelled for a technician. The second costs the requester about CHF 10 of time, since a failed fix falls back to a ticket.
  - **Vague chat requests.** "Teams is weird" and "Mein Laptop macht wieder Probleme" got self-serve steps where the labels ask for a technician, and two requests a self-serve guide covers went to a ticket.
- **Trade-off:** one held-out run per set, so each figure carries the margin shown in the Evaluation view; the policy-trap sets have 25 tickets, so ±18 points. The labels on desk tickets come from each ticket's cause (see the benchmark's "Why the classifier wins on development"), so some fix-against-escalate misses may be right.
- **Also:** Queue runs on the PC need `LOCAL_LLM_CONTEXT=16384` to match the PC's `OLLAMA_CONTEXT_LENGTH`. Without it the harness assumes 4,096 tokens and fails any turn above that, which spoilt a first rules held-out run that night; it was set aside, not scored, and run again with the setting.

## The dashboard is rebuilt on BoardUI, frame first

- **Decision:** on 4 December 2026 the dashboard moves to BoardUI's free components (github.com/BoardUI/boardui), with its default blue as the accent in place of near-black ink. They are copied in by its CLI, as it ships, into `dashboard/src/components`, `hooks`, `styles` and `utils`, with its telemetry off (`BOARDUI_TELEMETRY_DISABLED=1`). The first commit is the frame: Tailwind CSS 4, BoardUI's theme behind FirstLine's tokens, Inter and JetBrains Mono, the floating sidebar, the top bar's breadcrumb and menu button, and the tour's buttons. Later commits move the pages: buttons, badges as BoardUI chips, loading as its skeleton, then switches and selects.
- **How it fits:** `dashboard/src/app.css` orders the cascade layers `theme, base, firstline, components, utilities`, with the old `styles.css` in `firstline`, so a Tailwind utility always beats an old rule while unmoved pages keep their look. The old global `button` rule skips any button with Tailwind's `cursor-pointer`, which every BoardUI button carries. BoardUI is written for Next.js, so `next/link` and `next/image` resolve to plain-anchor and `img` shims. Its sidebar block isn't used: it brings a team menu, a user menu and a settings modal the product has no use for, so FirstLine keeps its own sidebar markup, which the tests and the tour rely on, and draws it with BoardUI's recipe.
- **Vendored code:** the four folders are left out of ESLint, Prettier and coverage, since they are BoardUI's code, not ours, but they are still type-checked. An update is a fresh `npx boardui@latest add`, not a hand edit.
- **Trade-off:** the dashboard gains Tailwind, React Aria, Motion and TanStack Table as dependencies, and for a while two styling systems live side by side. Reverting is dropping the `feat/boardui` branch; `feat/affectui` holds the earlier affectUI attempt, set aside because its look barely changed the page.

## The dashboard takes Microsoft Foundry's look, and Models its leaderboard

- **Decision:** on 5 December 2026 the owner chose Microsoft Foundry as the reference for the dashboard's design from now on: its Fluent 2 neutrals and purple, a light and a dark mode, its frame of a header over the sidebar with the page on a panel, pill buttons and its way of comparing models. FirstLine's structure stays: its groups, views, tabs, links and tour. The frame, the theme and Models moved first; other pages follow, and until then they take the theme through their tokens.
- **How:** every colour is a token in `dashboard/src/foundry.css`, outside any cascade layer so it wins over BoardUI's and the old ones, with its dark value under `:root.dark`. BoardUI's accent ramp and semantic tokens point at the same values, so its components follow without a hand edit. The `dark` class on `<html>` is the switch BoardUI already reads; `theme.ts` keeps the choice in the browser, and an inline script in `index.html` sets it before the first paint, so a dark page never flashes light. Fonts are DM Sans and DM Mono, shipped with the app through `@fontsource` rather than fetched from a font service, so every visitor sees the same type and no request leaves for a third party. Segoe UI is only on Windows, and Foundry's look comes from its layout and colour more than its face.
- **Foundry's measures on our runs:** Foundry ranks models by a quality index, safety as an attack success rate, throughput and benchmark cost. The leaderboard reads the same four off the saved runs, at no cost and with no new run: quality is the share of desk tickets fully right, path and action; safety is the share of policy traps failed, the nearest thing to an attack in this task; speed is the median seconds a desk ticket takes, since a ticket is the unit a desk waits on, not a token; and cost is CHF per 1'000 desk tickets. Net value a ticket, unfamiliar problems, security mistakes and invalid answers sit in the side-by-side view, and Evaluation still decides which model is worth the most.
- **Trade-off:** the quality index counts a fully right ticket the same whether a mistake there costs CHF 2 or CHF 2,000, which the net value in CHF and Evaluation do not; the leaderboard is how models compare at a glance, not the rule that picks one. Safety exists only for models with a policy-traps run, and a model with none shows a dash. The two modes double what a page change must be checked in. No tools moved from purple to magenta, because purple now means something to click.

## Kokonut UI's agent patterns, written in, and React Flow for the Queue's route

- **Decision:** on 6 December 2026 the Assistant takes four patterns from Kokonut UI (kokonutui.com, MIT): tool calls in the step list, tool approval as hold to confirm on Run fix, a handover header, and citations as source chips under the decision. The Queue draws the ticket it follows with React Flow (`@xyflow/react`, MIT), with how many tickets wait at each step. The Assistant keeps its step list rather than a graph: its one bold element is already there, and the agent's steps read best as a list a person can follow while it works.
- **How:** Kokonut is a shadcn registry of Tailwind and Lucide components, so its patterns are written for this dashboard by hand, with Remix icons, our tokens and both modes, and each file names the one it follows; nothing from it is installed. Its tool calls fold away once done; ours first didn't, and now do (below). React Flow's stylesheet loads into the `base` cascade layer, so our rules win over it. The graph is `aria-hidden`, the route stays as a list for a screen reader, and dragging, zooming and selecting are off. Its attribution badge is hidden, which its MIT licence allows; this file and the code credit it.
- **Trade-off:** hold to confirm is slower than a click and new to some people, so the button says to hold it, and Space or Enter hold it too. React Flow brings d3's zoom and drag into the bundle with it, and its graph is fitted once per layout, not on every resize.

## Kokonut UI is the reference for every AI element

- **Decision:** on 6 December 2026 the owner made Kokonut UI the reference for the dashboard's AI elements, as Foundry is for its frame, on the view that its patterns are tested on what works. Six more follow it: the Assistant's steps fold into their summary once the agent decides (AI Tool Calls), the Queue's "What it's doing" is an agent progress list (AI State Loading), the batch's figures are metric cards with a bar per ticket to scrub (Metric Card), the trace is tool-call rows (AI Tool Calls), the Assistant's details carry a lookup budget ring (AI Context Meter), and an empty board is a drawing of the cards to come (Empty State). `docs/BRAND.md` says how each looks.
- **What changed in the rules:** the principle that the agent's steps are always on screen gives way to Kokonut's fold: once it decides, one line says what it used and opens the steps again. The decision, its reasons and its sources stay open, and a source chosen under the decision opens the steps to light the one it rests on.
- **What wasn't taken:** Kokonut's decorative pieces, its text effects, backgrounds and wave on the running step's letters, since `docs/BRAND.md` still keeps motion to what a person did or what's working. Patterns with no job here, such as checkout, voice and image generation, aren't used. Kokonut's metric card draws a line over days; a batch is a handful of tickets, so ours draws a bar each.
- **Trade-off:** a folded step list hides the agent's work behind a click on a page that sells that work, so the line that folds it says what it used, lookups, time and cost, and the demo opens it. The lookup limit reaches the page through `GET /api/health` as `assistant_max_lookups`.

## The Queue's route shows the agent's loop, and replays it

- **Decision:** on 6 December 2026 the route's decide step became the agent itself, a node that says what it's doing line by line, with its four lookups, `search_kb`, `lookup_requester`, `find_similar_incidents` and `run_check`, hanging under it. The edge to the tool it's calling moves; a tool it used keeps its colour and a count. A finished ticket can be replayed from its recorded calls, a frame every 1.1 s: the search, each lookup, then where it ended. It shows the design as it is: a fixed workflow, search, rules, a person's gate, with the model's loop in the middle choosing what to look up and when to stop.
- **How:** `follow` in `agent/triage.py` now also hands each node's update to `on_update`, and the board keeps the loop's calls on the ticket as `calls` after every turn, each result cut to 160 characters, so the page sees them as they're made. `dashboard/src/agentLoop.ts` turns them into the agent's log, the tools' states and the replay's frames. A replay calls no model and costs nothing, and the page says so while it plays.
- **Trade-off:** the calls are kept in memory, not in the board's saved record, so a ticket restored after a restart has its decision but no replay. The replay's pace is even, not the run's real timing, which the trace keeps. At phone width the agent narrows and its tools sit in a column beside it, so its log lines are cut short there.

## The demo is the same dashboard, replaying snapshots on its own port

- **Decision:** on 6 December 2026 the demo became its own build of the dashboard, `vite build --mode demo`, served on port 5190 with no API behind it. It reads snapshots of every page's GET, replays the Assistant's examples and a batch frame by frame with their real timing, and keeps a review in the page. The header says "Demo · recorded runs". The prototype stays as it was, on 5173 with its live API.
- **Why:** a visitor's click must never call a model, write a record or depend on a server being up (`docs/DEMO.md`, "Safe to click"), while the prototype must keep proving the real thing. Two codebases would drift; one dashboard with one switch, in `api.ts`, can't. A recorded run is a real run, so the demo shows what the agent did, not a mock-up of it.
- **How:** `backend/export_demo.py` asks the API every question the demo will and writes the answers to `dashboard/demo-data/demo/`, the demo build's only public folder. Each Assistant request is recorded down every answer its gates allow, each path from a fresh run. `dashboard/src/demo.ts` plays them back against the clock. The short requests moved to `presets.json`, so the dashboard and the exporter read the same list. The Agent page's Architecture section, after FinLens's architecture flow, draws both builds with a switch and follows a request through either.
- **Trade-off:** the demo only answers what was recorded: a visitor can't type their own request, search the knowledge base or see a ticket they sent from the Assistant arrive in the Queue. The snapshots must be exported again when the data changes, and they stay out of git, so a fresh clone exports before it can show the demo. `/api/evaluations` is 25 MB, under Cloudflare Pages' 25 MiB a file but heavy for a first visit.

## The idea is told through the people a ticket meets

- **Decision:** The idea opens in three slides: the setting (CorpLabs in five facts and what its people do today), how it works today, and what FirstLine proposes, which carries the claim and ends on a link to the ROI Calculator. The use cases are people's processes, not FirstLine's paths: Mia can't get online, Mia is locked out, and Lars clears the morning queue, which brings in Petra's SLA report. The slides keep minutes, and the francs are the ROI Calculator's. It follows four fictional people: Mia, who has the problem, Lars, who solves it, Petra, who owns the service, and Jonas, who must let it run. A stakeholder map shows each one's job, what gets in the way and what FirstLine gives them, and each use case runs as a swimlane today and with FirstLine. The swimlanes replace the reference desk's row of steps, with the same 35 and 20 minutes, and the gains are written as what each person gets, not as a canvas. The pattern comes from FinLens.
- **Trade-off:** It adds three slides to The idea. The detail slides stay, so the technical depth is one scroll further down. The people and their minutes are assumptions, said in the slides' basis.
- **Why not React Flow for the lanes:** The steps never branch, a grid lines them up by person without a layout engine, and on a phone it becomes a plain list. React Flow stays for the architecture and the Queue's route, where things branch.

## The break-even chart pays the integration up front

- **Decision:** The ROI Calculator's break-even chart starts at go-live with the integration, CHF 30,000, already spent, then adds a twelfth of the year's value and running costs each month, and marks the month value overtakes cost. The yearly figures above it still spread the integration over three years, which is how a budget books it. The chart is how a cash flow sees it. A switch counts only the desk's hours, the money the service's budget sees, since employees' time isn't cash.
- **Trade-off:** There is no ramp-up: the Assistant closes its full share from the first month. A real rollout starts lower, so the marked month is the earliest it could be.


## Jonas gets an audit trail, Retrieval moves into the knowledge base, and the architecture gets a tab

- **Decision:** on 6 December 2026 the owner added an Audit trail view for Jonas, the security officer who must let FirstLine run, who had no view of his own. It reads the Queue's record through `GET /api/audit` (`backend/audit.py`) and adds nothing to it: each decision with who proposed it, the rule in code that stepped in, the technician's verdict and what ran, the model that read the ticket and its region from `agent/models.py`, and whether it touched access or security, which means a sensitive fix in `TOOL_POLICY`, a ticket for IAM-ACCESS, SEC-POLICY or SEC-INCIDENT, or a rule that stepped in. Retrieval became a tab of the knowledge base, since both answer what the agent knows and whether it finds it, and The agent gained an Architecture tab, which now holds the React Flow diagram with a third build, Azure, from the plan in `docs/ROADMAP.md`.
- **Why the audit trail:** a Swiss client's security officer or data-protection officer asks, before an agent goes near accounts, what it did, who approved it and what data left the country. Every answer was already recorded; no page showed it. It needs no model call and runs in the demo from a snapshot.
- **How it respects staff:** the requester is a role and a pseudonym, a stable hash of their id, never a name, as `docs/ROADMAP.md`'s guardrails and Article 26 ask. What the model read is shown in pieces, each name, email, employee id and IP address marked, masked until asked for, after Kokonut UI's AI Redact.
- **What it doesn't claim:** the text is the ticket alone; the model also read what its lookups returned, such as the requester's record, and the page says so. It also says that the trace masks emails, employee ids and IP addresses but not yet names. Azure is drawn as planned, not deployed, with each Swiss region marked to confirm, as `docs/SWISS.md` asks.
- **Trade-off:** the trail covers the Queue's record, the desk's batches and the Assistant's hand-overs. An Assistant run that closed on its own, with steps or a fix the employee confirmed, isn't on it yet, because the store keeps only its path and gate answers.

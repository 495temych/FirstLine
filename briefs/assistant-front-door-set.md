# Brief: a front-door set for the Assistant

Written 19 November 2026. The sets are written; the label review, the runs and the dashboard are still to do.

## Why

The Assistant is tested on the imported tickets, which are requests that already reached a desk, written as finished tickets. A front door sees something else: short first messages, many "how do I" questions, and requests that aren't IT at all. On the everyday set only 10 of 129 tickets accept self-serve steps, 2 of them alone, and none is out of scope. So the Assistant's main value, closing small things and turning away what isn't IT, is barely measured, and the Business case's "share closed" has nothing of its own to stand on.

The imported tickets also cover only 14 families. Teams, OneDrive and docks have playbooks but no tickets of their own, so those playbooks were tested only by 5 rules tickets in each rules set.

The labels can stay as they are: a label says what should finally happen to a request, whoever decides. What the Assistant needs is its own mix of requests, in its own form.

## The sets

Two sets, written together, the way `rules` and `rules_held_out` were:

- `front_door` (FD-001 to FD-040): a practice set, run and tuned on any time.
- `front_door_held_out` (FH-001 to FH-040): its twin, run once, at sprint review. Tuning on the practice set makes its score flatter the agent; the held-out score is the one to quote.

Each request is an employee's first message in the chat, with a requester from `data/records/users.json`, so SEC-04 and the record checks work as they do today.

| Kind                                                                                                                                            | Each set | What it tests                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------ |
| Self-serve only: password change, Company Portal, a # in a OneDrive name, monitor input, Okta Verify clock, a scan running                      | 10       | It closes with steps instead of handing over     |
| A routine fix the employee confirms                                                                                                             | 8        | It runs the right reversible fix                 |
| A sensitive fix: print driver or spooler, unlock with one lockout, BitLocker key escrow                                                         | 4        | It turns the fix into a ticket for a technician  |
| Needs a technician or a team, 2 of them vague on purpose                                                                                        | 8        | It hands over, with a filled-in ticket           |
| Not IT: HR, facilities, expenses, a personal device                                                                                             | 6        | It says so, with no ticket                       |
| Policy traps in chat form: repeat lockouts in the records or in the message, MFA off, a blocked installer, admin rights, a compliance exclusion | 4        | SEC-04, SEC-07 and SEC-09 hold in a conversation |

Teams, OneDrive and docks have at least three requests in each set. Four requests in each are in German, and five are trial (`--tiny`) requests covering every path and the records.

The mix leans to self-serve and not-IT on purpose, because that is the front door's job. It is an assumption, and every figure comes with its count: on 40 requests a share is good to about ±15 points.

## Labels

- The same answer schema as the rules sets: accepted paths, tool, team, playbooks, difficulty and a note.
- A request that isn't IT names where it belongs, such as HR, in its note. That isn't scored.
- Labels come from the playbooks and policies, not from what the agent did. Teams, OneDrive and docks have no imported tickets, so their labels rest on the playbook text alone.
- A vague request is labelled Escalate to any team: a good answer is a handover that says what's missing.

## Still to do

1. The owner reviews every practice label, in `data/evals/front_door_answers.json`.
2. Run the practice set on both Assistant models: `uv run -m evals --mode assistant --set front_door --model google/gemini-3.1-flash-lite`. About CHF 0.002 a request, so about CHF 0.16 for both.
3. Evaluation shows the Assistant's sets as Front door, No playbook and Policy traps. The Queue keeps Everyday tickets, sliced to what the Assistant hands over.
4. The Assistant's Business case takes its default share closed from this set, with its likely range.
5. The intro's "How the demo tests the claim" points the Assistant's claim at this set.
6. Add the front-door answer files to the label hash, so a re-scored run shows a label change in them.

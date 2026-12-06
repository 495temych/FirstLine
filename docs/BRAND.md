# Brand

FirstLine looks like Microsoft Foundry, the console its likely buyers already use for AI work: a header across the top, a sidebar to move around, the work in the middle on a panel, and its details on the right. Foundry is the reference for every visual and interaction choice from 5 December 2026 on: when this file doesn't settle a question, do what Foundry does, in its Fluent 2 design language. Pages move over a few at a time; the frame, the theme and Models have. What makes it an AI product is what sits in the middle. The agent's steps are the main thing on the page, every decision says why next to it, and a person decides at every gate. For those AI elements, Kokonut UI (kokonutui.com/docs/ai) is the reference, as Foundry is for the frame: when an element shows an agent's work, its tools, its sources, its budget or a person's approval, start from Kokonut's pattern for it, written for this dashboard in our tokens and icons, and name it in the file.

## Principles

- **The agent shows its work.** Its steps, what each one found and what it cost are on screen, in order, as they happen. Once it decides, they fold into one line that says what it used and opens them again, as Kokonut's tool calls do; the decision, its reasons and its sources stay open.
- **One bold element per page.** The agent's steps in the Assistant, the board in the Queue, the route in The agent, the chart in Retrieval, the table of decisions in the Audit trail. Everything else is quiet and tabular.
- **Colour means something.** Purple is something you can do, amber is a person deciding, and each path has its colour. Nothing else is coloured, and nothing relies on colour alone.
- **Dense, not crowded.** Rows are compact like Jira's, and whitespace separates groups, not items.

## Fonts

Two open-licence faces, shipped with the app through `@fontsource`, so every visitor sees the same type and no browser asks a font service:

- **Interface**: DM Sans, a soft geometric face with round o and a and low contrast, calm at 14 px in dense tables and less square than Segoe UI. Fluent's ramp: 14 px body, 12 px captions, 16 px for a card's title, 20 px for a section and 28 px for a page's title, weights 400, 500, 600 and 700.
- **Tools, queues, ticket ids and code**: DM Mono, drawn with DM Sans so the two match, weights 400 and 500.

Numbers use tabular figures.

## Colours

Two modes, light and dark, as Foundry has. A switch in the header changes it and the browser keeps the choice; until then the system's setting decides. Every colour is a token in `dashboard/src/foundry.css`, with its dark value under `:root.dark`, and nothing in a component is a raw hex value. BoardUI's tokens point at the same ones, so its controls follow.

| Token | Light | Dark | Use |
|---|---|---|---|
| Frame | `#F5F5F5` | `#0F0F0F` | The header and sidebar, Foundry's chrome |
| Canvas | `#FAFAFA` | `#1F1F1F` | The page's panel |
| Surface | `#FFFFFF` | `#141414` | Cards, tables and inputs |
| Sunken | `#F5F5F5` | `#292929` | The requester's message, code, a selected row |
| Border | `#E0E0E0` | `#333333` | 1 px hairlines; `#D1D1D1` and `#525252` for controls |
| Ink | `#242424` | `#FFFFFF` | Main text |
| Ink secondary | `#424242` | `#D6D6D6` | Supporting text |
| Ink muted | `#616161` | `#ADADAD` | Labels, captions and metadata |
| Foundry purple | `#6B4FD8` | text `#B29CF9`, fill `#6B4FD8` | Buttons, links, focus, the open tab and the open view's icon; tint `#F3F0FE` or purple at 22% |
| Gate amber | `#F2B705` | `#F2B705` | A person decides, and nothing else |
| Danger | `#C50F1F` | `#F1707B` | Something failed |

Charts colour series by who made the model, from `--series-1` to `--series-6` (blue, purple, cyan, teal, orange, magenta), as Foundry colours its bars by publisher. A best value in a table carries Foundry's gold trophy.

Each path has one colour, used for its label and for the line beside the agent's steps once it decides:

| Path | Light | Dark | Label tint |
|---|---|---|---|
| Self-serve | `#107C10` | `#6CCB5F` | the colour at 16% in dark |
| Auto-fix | `#0F6F7A` | `#4FC3CF` | |
| Escalate | `#B5480E` | `#F0905A` | |
| Out of scope | `#5E6878` | `#A3ACBA` | |
| No tools | `#A3266F` | `#EE7FBF` | |

No path is purple, so a path is never mistaken for something to click: No tools moved from purple to magenta when purple became the action colour.

## Shape and space

- A 4 px grid. Panels are padded 16 px, rows 6 to 8 px.
- Corners, as Fluent: 4 px on inputs and selects, 6 px on sidebar rows, 8 px on cards and tables, 12 px on panels and the page's own corner, and round on buttons, pills and avatars, as Foundry's buttons are.
- Hairline borders separate things. In dark mode cards sit darker than the page with a border, not a shadow. Shadows only lift what floats: a drawer, a popover, a menu.
- Text lines stay under about 80 characters.

## Layout

Every page has Foundry's frame:

- **Header** across the top, on the chrome: the FirstLine mark and name, then "/ CorpLabs AG service desk" as Foundry shows its project, the breadcrumb of where you are, and at the right the tour button and the dark mode switch.
- **Sidebar** under it, on the same chrome: the four groups (Start here, Try it, Is it worth it?, How does it work?) as small grey group names, as Foundry's Create, Observe and Improve, with their ten views, each with a Remix line icon. The open view is a raised row in bold, its icon purple. A footer names the company, CorpLabs AG, Service desk, Zürich, and the model in use; the header carries only the product's name. At phone width it folds into a menu button in the header.
- **Page**: on a panel with a rounded top-left corner, the page's title and its one-sentence answer, then a row of tabs, underlined in purple when open, for a view with more depth.
- **Tour**: a five-chapter tour in a panel at the bottom right, with a purple top edge. It never covers the page's own controls on a phone.

Models is Foundry's model leaderboard, on our own runs: a card for each of Foundry's four measures (quality, safety, speed and cost) with its five best models as bars, then a table of every model, sortable by any measure, with a box to pick models for comparing; a trade-off chart of quality against cost, safety or speed, chosen from a list, with the most attractive quadrant shaded and a box per model to hide it; and "Compare models", side by side, each column picked from a list, with a trophy on the best of each measure. `docs/DECISIONS.md` says how the measures are read off our sets.

The Assistant is a conversation with the message box at the bottom, or in the middle of the page before the first message. The ticket's details sit in a panel on the right, which stacks below the conversation at phone width. The Queue is a board, its review a drawer on the right. A ticket the Assistant sent carries a small purple "From the Assistant" chip on its card, and the Assistant shows the hand-off as three steps, the current one in bold, with a purple button to follow it. The ROI Calculator keeps the reader's inputs in a panel on the left, each with a one-line hint under it, beside a deck of slides; the panel stacks above the deck at phone width. Tickets is a list with its filters on top.

## Components

Controls come from BoardUI (`dashboard/src/components/`, vendored as it ships; `docs/DECISIONS.md` says why), drawn in Foundry's look by the tokens in `foundry.css`. Use its component before writing one: `Button` and `IconButton` for buttons, `Breadcrumb`, and the rest as pages move over. Where Foundry has a pattern, copy its shape: a leaderboard, a compare view with a back arrow, a select labelled on its left, a header switch. Style with tokens, never a raw colour, join classes with `cx` from `@/utils/cx`, and draw icons from `@remixicon/react`. Pages not yet moved keep their CSS in `styles.css`, which sits in a lower cascade layer than Tailwind's utilities; check every change in both modes.

- **Path and status labels**: small, tinted, with the colour's text, such as Escalate or Waiting.
- **Buttons**: pills, as Foundry's. Purple for the one main action on a view, outlined for the rest, plain for the least. A button that calls a model says its price.
- **Evidence links**: trace, saved run, code path, each saying where it goes.
- **Step list**: the agent's steps as checked items on one line, each with its tool's icon, what it found, its time and its cost, and a rule that changed the decision as a step of its own. A line above says what the agent used once it decides, such as "Used 2 lookups, 0.8 s", or what it's on while it works, and the step that runs counts its seconds. Once the agent decides, the rows fold into that line, which opens them again, and choosing a source opens them to light its step (`Checklist.tsx`, after Kokonut UI's AI Tool Calls).
- **Sources**: under a decision, "Rests on" and a chip per guide or lookup it cites, with a citation code dropped struck through. Choosing a chip shows its passage below and lights its step in the list (`Sources.tsx`, after Kokonut UI's AI Inline Citations).
- **Hold to confirm**: an action that changes a system, such as Run fix, runs only after a press held for 0.9 s, mouse, touch, Space or Enter, while the button fills; a click does nothing and says so under it (`HoldButton.tsx`, after Kokonut UI's AI Tool Approval). A fix that ran folds into one green line naming its tool, which opens to its output.
- **Handover**: the team's initials in a square, "Handover to" the team, and the promise that nobody asks the employee twice, above what it carries.
- **Route graph**: in the Queue, the ticket being followed drawn with React Flow (`AgentFlow.tsx`): a box per step in its state's colour, with the decide step drawn as the agent, a card with the sparkle mark, "Model loop · 4 lookups" and its latest four log lines (reading the ticket, each call in DM Mono, then what it decided), and its four tools in dashed boxes under it that turn solid green once used, with a count, and purple while called. "Replay the run" under a finished ticket plays it again from its record, and says that no model is called; the way off the line under the rules and the technician, and under each box how many of the batch's tickets are there now. It runs down the page at phone width. It's a picture, so nothing in it can be dragged, zoomed or picked, and the same route is read out as a list for a screen reader and in words below it.
- **Agent progress**: in the Queue, "What it's doing" is a step per station on a rail that fills as each finishes: a dot still to come, a turning ring while it works, a check when done, an amber pause where a person decides, a cross where it stopped, and under each what it found in a sentence. The line above says what's happening now with the seconds counting, and a closed ticket folds into "Worked for 0.9 s · 6 steps" (`RunProgress.tsx`, after Kokonut UI's AI State Loading).
- **Lookup budget**: in the Assistant's details, a ring for how much of the loop's budget a run used, the fuller of its lookups and its francs, green, then amber past 70% and red at the limit. It opens a popover with both limits as bars and each lookup with its cost (`BudgetMeter.tsx`, after Kokonut UI's AI Context Meter).
- **Trace**: a ticket's Langfuse trace as tool-call rows, each with its tool's icon and plain name, a bar for when it ran, its time, and tokens and cost for a model call (`TraceView.tsx`, after Kokonut UI's AI Tool Calls).
- **Redacted text**: what a model read, with each personal detail a neutral chip named by its kind and number, such as Name 1, masked until "Show personal details" (`Audit.tsx`, after Kokonut UI's AI Redact). Chips are grey, not purple, since they aren't something to click.
- **Chain of custody**: a decision's steps down a rail: arrived, the agent proposed, the rules in code, and the person, whose dot is amber; a rule that stepped in has a red dot (`Audit.tsx`).
- **Empty state**: a drawing of the cards to come, fanned, a one-line title and how they arrive, never an empty panel with a sentence (`Queue.tsx`, after Kokonut UI's Empty State).
- **Gate card**: amber border and tint, saying what waits and what each answer does.
- **Message box**: who's asking and whether the knowledge base is on, inside the box, beside the button.
- **Metrics**: a number with the question it answers, its n, what good looks like and its source, never a big number on its own. Where the number sums tickets, a metric card puts a bar per ticket under it, which a pointer or the arrow keys scrub to read one ticket in place of the total; a review's bar takes its verdict's colour (`MetricCard.tsx`, after Kokonut UI's Metric Card, with bars, not a line, since a batch is a handful of tickets).
- **Slides**: a view tells its story as a deck. Each slide has a kicker in sentence case, one headline claim with its number, at most four figures or one visual, and a basis band at the foot saying what it stands on. A figure's tone is a small dot before its label, never a coloured edge. The last slide of a deck may be dark.
- **Badges** (`motion/Badge.tsx`): small, tinted, with the colour's text; a dot that pulses only while something runs.
- **Loading**: the shape of the slides to come (`motion/Loading.tsx`), never a blank page or a spinner on its own.

## Motion

About 150 ms, only in answer to something a person did: a drawer opening, a step being checked off, a disclosure expanding. A step that is working shows it, and nothing else moves on its own. `prefers-reduced-motion` turns it off.

The patterns follow transitions.dev and affectUI, written for this dashboard rather than copied, in `dashboard/src/motion/` and the tokens `--quick` (150 ms), `--settle` (220 ms) and `--ease-out` on `:root`:

- **A figure that changes** cross-fades only the characters that moved, when a person moves a slider (`Num`). It never animates on load.
- **The chosen pill or open tab** slides its tint or underline to the next one picked (`useIndicator`).
- **A disclosure** opens to its height instead of jumping.
- **Loaded content** fades up once, 4 px, when it arrives; while it loads, its skeleton pulses.
- **The agent's steps** come in one by one while it works.
- **The route graph's edges** into the step that's working and to the tool the agent is calling move; no other edge does. While it thinks, the agent's border breathes in the accent, its sparkle turns gently and each new log line fades up. Reduced motion stills all of it.
- **A held button** fills from left to right over the hold, and empties when let go.
- **A step that works** turns its ring; the rail to the next fills when it's done.
- **Folded steps** open and close with their chevron, on a click.

## Avoid

- Decorative motion, gradients, glows and sparkles for "AI". The FirstLine mark is the one gradient, as Foundry's logo is.
- All-caps labels, numbered markers on things that aren't a sequence, and grids of identical cards with the same shadow.
- A coloured border on one edge of a panel. The step list's line is the only one-edge line, and it is a route, not a border.

## Tone

Plain English, sentence case and no exclamation marks. Name a button after what it does, such as "Run fix". Money in francs is written as CHF 2'000.

## People and swimlanes

The idea tells its story through four people. Each has a drawn portrait (`Portrait.tsx`): flat shapes on a soft brand circle, a hint of a face and no more, so they read as roles rather than real people, and always with the name beside them. FirstLine itself is its purple mark. A swimlane (`Lanes.tsx`) is a CSS grid, one row per person and one column per step, because the steps never branch and a grid becomes a list on a phone. On its cards a wait is a grey pill with a clock, a pain a red dot and line, a person's decision amber (`--gate`), FirstLine's steps the accent tint with "seconds", and a step that happens only sometimes is dashed. Each lane ends with each person's hands-on minutes and the time until it's solved.


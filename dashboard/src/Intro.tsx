import { useState, type MouseEvent, type ReactNode } from "react";
import { Carries, FirstLineFlow } from "./introParts";
import { LaneLegend, Lanes, LaneTotals } from "./Lanes";
import { linkTo, type TabId, type ViewId } from "./nav";
import { Pills } from "./Pills";
import { Portrait } from "./Portrait";
import { Figure, Figures, Slide } from "./Slide";
import { Stakeholders } from "./Stakeholders";
import { JOBS, PEOPLE, type Job } from "./story";

type Go = (view: ViewId, tab?: TabId) => void;

function To({
  go,
  view,
  tab,
  children,
}: Readonly<{ go: Go; view: ViewId; tab?: TabId; children: ReactNode }>) {
  return (
    <a
      href={linkTo(view, window.location.search, tab)}
      onClick={(event: MouseEvent) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey) return;
        event.preventDefault();
        go(view, tab);
      }}
    >
      {children}
    </a>
  );
}

/** Each part of the claim, and the view that tests it. */
const TESTS: { claim: string; view: ViewId; tab?: TabId; where: string }[] = [
  {
    claim: "It closes small issues where the employee starts, safely.",
    view: "assistant",
    where: "Assistant",
  },
  {
    claim: "What it can't close reaches a technician ready to work.",
    view: "queue",
    where: "Queue",
  },
  {
    claim: "It gives back more than it costs, at your desk's numbers.",
    view: "roi",
    where: "ROI Calculator",
  },
  {
    claim:
      "It decides right often enough to beat always handing over, and knows when to try.",
    view: "evaluation",
    where: "Evaluation",
  },
  {
    claim:
      "It runs on a model that is cheap enough, and keeps data where it may go.",
    view: "models",
    where: "Models",
  },
  {
    claim: "It never runs something risky, whatever the model says.",
    view: "safety",
    where: "Safety",
  },
];

/** What gets better beyond the minutes. */
const QUALITY = [
  {
    title: "The same answer every time",
    text: "Every employee gets the playbook's steps, checked against their own record, at any hour, not whatever the technician on duty remembers.",
  },
  {
    title: "Nothing privileged runs on its own",
    text: "The Assistant only runs reversible fixes the employee confirms. Anything else is a proposal a technician approves.",
  },
  {
    title: "Rules live in code, not in the prompt",
    text: "SEC-04 sends a repeat lockout to security whatever the model decides. The few mistakes that cost the most are blocked, not hoped away.",
  },
  {
    title: "Confidence is earned, not reported",
    text: "It tries a fix only where its record on that cause clears the bar, and the gaps it finds become the next article to write.",
  },
];

/** The value–irritant matrix, without numbers: the ROI Calculator prices it. */
const QUADRANTS = [
  {
    id: "simplify",
    title: "Simplify",
    what: "Helps the desk, not the employee: make it easy to ask.",
    e: "Access that needs the owner's approval",
  },
  {
    id: "increase",
    title: "Increase",
    what: "Helps both: where an engineer adds value.",
    e: "Diagnosing a slow laptop",
  },
  {
    id: "eliminate",
    title: "Eliminate",
    what: "Helps nobody: it exists only because something failed.",
    e: "An expired certificate nobody renewed",
  },
  {
    id: "automate",
    title: "Automate",
    what: "Helps the employee: let the Assistant close it.",
    e: "A lockout the employee can clear",
  },
] as const;

/** The company in a few facts. Staff and offices are `docs/SPEC.md`'s; tickets
 * are the ROI Calculator's default of 1.5 a person a month. */
const COMPANY = [
  { k: "Headquarters", v: "Zürich" },
  { k: "Offices", v: "Frankfurt, Munich, Milan and three in the US" },
  { k: "Staff", v: "About 630" },
  { k: "IT tickets", v: "About 950 a month" },
  {
    k: "Who answers",
    v: "One service desk first, then desktop, network, identity, application or security",
  },
];

/** Whose process to follow, with the moment it starts in their words. */
function UseCase({
  job,
  onJob,
}: Readonly<{ job: Job; onJob: (id: string) => void }>) {
  return (
    <div className="job-head">
      <Pills
        legend="Use case"
        options={JOBS.map((j) => j.id)}
        value={job.id}
        label={(id) => JOBS.find((j) => j.id === id)?.label ?? id}
        onChange={onJob}
      />
      <p className="job-example">
        <Portrait who={job.owner} size={28} />
        <span>&ldquo;{job.example}&rdquo;</span>
      </p>
    </div>
  );
}

/** What each person gets back, in one line, by their face. */
function Gains() {
  return (
    <div className="gains">
      {PEOPLE.map((p) => (
        <div key={p.id} className="gain">
          <Portrait who={p.id} size={36} />
          <p>
            <b>{p.name}</b>
            {p.gains[0]}
          </p>
        </div>
      ))}
    </div>
  );
}

/** Start here, as slides told through the people a ticket meets: the company
 * and what each of them does today, their processes as they run today, and what
 * FirstLine proposes, in time saved, leading on to the ROI Calculator to put
 * francs on it. Then the minutes, the process, what a handover carries, what
 * gets better, which work to automate, where the demo tests it, and what it all
 * assumes. No francs here: the ROI Calculator prices it at the reader's numbers. */
export function Intro({ go }: Readonly<{ go: Go }>) {
  const [jobId, setJobId] = useState(JOBS[0].id);
  const job = JOBS.find((j) => j.id === jobId) ?? JOBS[0];
  return (
    <div className="deck intro">
      <Slide
        id="setting"
        kicker="1 · The setting"
        title="CorpLabs AG runs from Zürich with about 630 people, and every IT problem they have goes through one service desk"
        basis="CorpLabs AG and its people are fictional. Pick a person to read what they do today."
      >
        <dl className="company">
          {COMPANY.map((c) => (
            <div key={c.k}>
              <dt>{c.k}</dt>
              <dd>{c.v}</dd>
            </div>
          ))}
        </dl>
        <Stakeholders go={go} />
      </Slide>
      <Slide
        id="today"
        kicker="2 · How it works today"
        title="Whoever's process it is, every IT problem becomes a ticket that waits for a person to read it"
        basis="The desk has no AI. The minutes are assumptions, written down once in evals/utility.py: about 35 of a technician's and 20 of the employee's a ticket."
      >
        <UseCase job={job} onJob={setJobId} />
        <Lanes
          steps={job.today}
          label={`${job.label}, today`}
          names={job.names}
        />
        <LaneTotals job={job} side="today" />
        <LaneLegend which="today" />
      </Slide>
      <Slide
        id="proposal"
        kicker="3 · What FirstLine proposes"
        title="An Assistant employees chat with first, and a Queue that proposes: small issues close without a technician, the rest arrive ready to work, and nothing risky ever runs"
        basis="The same use cases and the same assumed minutes. FirstLine never takes a person's decision for them."
      >
        <UseCase job={job} onJob={setJobId} />
        <Lanes
          steps={job.with}
          label={`${job.label}, with FirstLine`}
          names={job.names}
        />
        <LaneTotals job={job} side="with" />
        <LaneLegend which="with" />
        <h3 className="slide-sub">What each of them gets back</h3>
        <Gains />
        <p className="cta">
          <span>
            What are those hours worth at your desk? Put in your staff, your
            ticket volume and your rates.
          </span>
          <To go={go} view="roi">
            Estimate it in CHF in the ROI Calculator →
          </To>
        </p>
      </Slide>
      <Slide
        id="before-after"
        kicker="Before and after · minutes a ticket"
        title="A small issue closes in the chat, and a handover saves a technician 15 minutes"
        basis="Minutes saved against the desk with no AI, when the decision is right. A try that doesn't work costs the employee about 8."
      >
        <Figures>
          <Figure
            value="55 → 0 min"
            label="Closed in the Assistant: no technician, no waiting"
            tone="employee"
          />
          <Figure
            value="35 → 20 min"
            label="Handed over filled in: the technician starts at the diagnosis"
            tone="desk"
          />
          <Figure
            value="−18 min"
            label="A privileged fix the Queue proposes, approved at a glance"
            tone="desk"
          />
          <Figure
            value="No ticket"
            label="Not IT: the employee is sent to the right place in a minute"
          />
        </Figures>
      </Slide>
      <Slide
        id="with-firstline"
        kicker="The process with FirstLine"
        title="The same policy, with two agents and a technician deciding anything privileged"
        basis="Technician + employee minutes each outcome saves against the desk with no AI, when it is right."
      >
        <FirstLineFlow />
      </Slide>
      <Slide
        id="carries"
        kicker="What a handover carries"
        title="A ticket the Assistant hands over arrives filled in: each item saves a step of today's desk"
        basis="Built: what the agent fills in today. Next: on the roadmap."
      >
        <Carries />
      </Slide>
      <Slide
        id="quality"
        kicker="Quality gains"
        title="It's not only faster: the answers get more consistent and the risky ones are blocked"
      >
        <div className="idea-cards">
          {QUALITY.map((i) => (
            <article key={i.title} className="idea-card">
              <h3>{i.title}</h3>
              <p>{i.text}</p>
            </article>
          ))}
        </div>
      </Slide>
      <Slide
        id="sort"
        kicker="Sort the work before automating it"
        title="The best service is no service: automate what helps the employee, remove what helps nobody"
        basis="Every kind of problem sits in one quadrant. The ROI Calculator says what each one costs at your numbers."
      >
        <div className="matrix-grid">
          {QUADRANTS.map((q) => (
            <div key={q.id} className={`matrix-cell matrix-${q.id}`}>
              <p className="matrix-head">
                <span className={`matrix-tag tag-${q.id}`}>{q.title}</span>
              </p>
              <p>{q.what}</p>
              <p className="quiet">For example: {q.e}.</p>
            </div>
          ))}
        </div>
      </Slide>
      <Slide
        id="tests"
        kicker="How the demo tests the claim"
        title="Six parts of the claim, each tested in its own view"
      >
        <ol className="claim-tests">
          {TESTS.map((t) => (
            <li key={t.where}>
              <span>{t.claim}</span>
              <To go={go} view={t.view} tab={t.tab}>
                {t.where}
              </To>
            </li>
          ))}
        </ol>
      </Slide>
      <Slide
        id="assumptions"
        kicker="What it all assumes"
        tone="dark"
        title="One way in, one desk, synthetic tickets"
      >
        <ul className="assumptions">
          <li>
            Every IT issue gets a ticket, and the Assistant is the only way in:
            no phone line, no email to the desk.
          </li>
          <li>
            Only what the Assistant can&apos;t close reaches the Queue, so the
            Queue never sees self-serve steps or requests that aren&apos;t IT.
          </li>
          <li>
            Minutes are what today&apos;s desk spends, and a technician catches
            9 in 10 wrong proposals before they run.
          </li>
          <li>
            The tickets are synthetic and labelled by hand, so it&apos;s the
            method that counts. The ROI Calculator takes your numbers.
          </li>
        </ul>
      </Slide>
    </div>
  );
}

/** Who FirstLine is for, and how two everyday jobs run at CorpLabs today and
 * with FirstLine, step by step. After FinLens's stakeholder map and swimlanes:
 * each person's job, what gets in the way and what would help, without naming
 * the canvas. The people are fictional, and every minute is an assumption,
 * the same as the reference desk in `evals/utility.py` and `docs/DEMO.md`. */
import type { ViewId } from "./nav";

export type Actor = "mia" | "lars" | "petra" | "jonas" | "firstline";
export type Stance = "asks" | "answers" | "owns" | "guards";

export interface Person {
  id: Exclude<Actor, "firstline">;
  name: string;
  role: string;
  /** How many people like them at CorpLabs. */
  count: string;
  stance: Stance;
  /** One line in their own words. */
  quote: string;
  /** Their week in three sentences: the job, what gets in the way, what would help. */
  story: string;
  job: string[];
  pains: string[];
  gains: string[];
  /** The views that serve them, in the order they'd open them. */
  views: ViewId[];
}

export const STANCES: Record<Stance, { label: string; note: string }> = {
  asks: { label: "Has the problem", note: "Every employee" },
  answers: { label: "Solves it", note: "The desk" },
  owns: { label: "Owns the service", note: "Budget and SLA" },
  guards: { label: "Lets it run", note: "Security" },
};

export const PEOPLE: Person[] = [
  {
    id: "mia",
    name: "Mia",
    role: "Account manager, Sales",
    count: "1 of ~630 staff",
    stance: "asks",
    quote:
      "I've a client call in twenty minutes and the Wi-Fi won't let me in.",
    story:
      "Mia sells to CorpLabs's biggest clients, between Zürich, Milan and a lot of trains. When something breaks, she opens a ticket and waits, often for hours, for an answer that turns out to be three steps in a playbook. Back from a trip, she's locked out, and nobody tells her whether that's routine or something worse.",
    job: [
      "Get back to work fast",
      "Not explain the same problem twice",
      "Know who has her ticket and when it's done",
    ],
    pains: [
      "Waits hours for a fix that takes five minutes",
      "Asked again for details she already gave",
      "No idea where her ticket is",
    ],
    gains: [
      "Fixes small issues herself, in the chat, in minutes",
      "Tells it once: the ticket arrives filled in",
      "Told who has it, and why, the moment it's handed over",
    ],
    views: ["assistant"],
  },
  {
    id: "lars",
    name: "Lars",
    role: "Engineer, IT service desk",
    count: "on the service desk",
    stance: "answers",
    quote: "Half my morning is reading tickets I could answer with a link.",
    story:
      "Lars works the desk's queue and keeps the knowledge base. Most of his time goes into reading, looking people up and routing, not fixing, and the same problems come back every week. What he learns stays in his head unless he finds time to write it down.",
    job: [
      "Clear the queue within the SLA",
      "Fix what needs a person, properly",
      "Keep the knowledge base right",
    ],
    pains: [
      "Reads, looks up and classifies every ticket by hand",
      "Chases the employee for what's missing",
      "Writes the same answer again and again",
    ],
    gains: [
      "Tickets arrive classified, with the checks already run",
      "Approves a proposed fix at a glance, or corrects it",
      "A correction teaches the knowledge base, through a gate",
    ],
    views: ["queue", "knowledge"],
  },
  {
    id: "petra",
    name: "Petra",
    role: "Head of IT service",
    count: "owns the desk's budget and SLA",
    stance: "owns",
    quote: "Show me the hours it gives back, and what it costs to get them.",
    story:
      "Petra runs the service desk and answers for its SLA and its budget. Her engineers spend their days on tickets that shouldn't need them, while the hard ones wait. She'll back an AI only if it shows what it saves at her own numbers, and where it fails.",
    job: [
      "Meet the SLA with the team she has",
      "Spend the budget where it pays",
      "Show the business the service gets better",
    ],
    pains: [
      "Engineers busy with repeat tickets",
      "Can't tell if an AI tool pays for itself",
      "Vendor numbers she can't check",
    ],
    gains: [
      "Hours given back to the desk, at her own rates",
      "Every figure with its denominator and its margin",
      "Autonomy that grows only where the record earns it",
    ],
    views: ["roi", "evaluation", "models"],
  },
  {
    id: "jonas",
    name: "Jonas",
    role: "Information security officer",
    count: "signs off anything that touches access",
    stance: "guards",
    quote:
      "A routine unlock on a compromised account is how an attacker stays in.",
    story:
      "Jonas guards CorpLabs's accounts and data. A tired engineer who unlocks an account after two lockouts in a day can hand an attacker the keys, and he finds out at the audit. He'll let an agent near tickets only if its rules are code, every decision is traced and data stays where it should.",
    job: [
      "Keep accounts and data safe",
      "Know who did what, and why",
      "Keep data where Swiss law allows",
    ],
    pains: [
      "Risky unlocks done as routine",
      "No record of why a decision was made",
      "Staff pasting tickets into public AI tools",
    ],
    gains: [
      "Rules in code the model can't argue with, such as SEC-04",
      "Every run traced, personal data masked",
      "Models served in the EU, with no prompts kept",
    ],
    views: ["audit", "safety", "how"],
  },
];

export interface Step {
  who: Actor;
  text: string;
  /** Hands-on minutes. The agent's steps have none. */
  min?: number;
  /** Time spent waiting before this step. */
  wait?: string;
  /** What this step costs today. */
  pain?: string;
  /** Happens only on some tickets. */
  sometimes?: string;
  /** A person's decision, the step FirstLine never takes for them. */
  decides?: boolean;
}

export interface Job {
  id: string;
  /** Whose process it is, in their words: "Mia can't get online". */
  label: string;
  /** The person whose process it is. */
  owner: Exclude<Actor, "firstline">;
  /** The moment it starts. */
  example: string;
  /** Who a row stands for, where it isn't the person: "Employees". */
  names?: Partial<Record<Actor, { name: string; role: string }>>;
  leadToday: string;
  leadWith: string;
  today: Step[];
  with: Step[];
}

/** Three everyday processes at CorpLabs, each owned by one person. */
export const JOBS: Job[] = [
  {
    id: "online",
    label: "Mia can't get online",
    owner: "mia",
    example:
      "My laptop won't join the office Wi-Fi, and my client call is in 20 minutes.",
    leadToday: "Hours, often the next day",
    leadWith: "A few minutes",
    today: [
      { who: "mia", text: "Opens a ticket and describes it", min: 5 },
      {
        who: "lars",
        text: "Reads it, looks Mia up, classifies it",
        min: 5,
        wait: "hours in the queue",
        pain: "Lookup and routing, not IT",
      },
      {
        who: "lars",
        text: "Asks Mia what's missing",
        min: 5,
        pain: "Back and forth by chat",
      },
      { who: "mia", text: "Answers, and waits again", min: 5, wait: "an hour" },
      {
        who: "lars",
        text: "Finds the answer in the knowledge base",
        min: 10,
        pain: "It was in a playbook all along",
      },
      {
        who: "lars",
        text: "Walks Mia through the fix, writes it up",
        min: 15,
        pain: "Both on a call for a 3-step fix",
      },
      { who: "mia", text: "Is there for the fix, misses the call", min: 10 },
    ],
    with: [
      { who: "mia", text: "Describes it in the Assistant", min: 2 },
      { who: "firstline", text: "Searches the playbooks, looks Mia up" },
      { who: "firstline", text: "Gives her the playbook's steps" },
      { who: "mia", text: "Follows them, and it works", min: 5, decides: true },
      {
        who: "lars",
        text: "Gets it filled in, if the steps don't work",
        min: 20,
        sometimes: "Only if they don't",
      },
    ],
  },
  {
    id: "lockout",
    label: "Mia is locked out",
    owner: "mia",
    example: "I'm locked out of my account, again, the morning after a trip.",
    leadToday: "Half a day, and sometimes the wrong fix",
    leadWith: "Under an hour, and never the wrong one",
    today: [
      { who: "mia", text: "Gets a colleague to open a ticket", min: 10 },
      {
        who: "lars",
        text: "Reads it, looks Mia up, classifies it",
        min: 5,
        wait: "hours in the queue",
      },
      {
        who: "lars",
        text: "Checks where the lockouts came from",
        min: 10,
        pain: "Easy to skip when the queue is long",
      },
      {
        who: "lars",
        text: "Unlocks the account",
        min: 10,
        pain: "2 lockouts in a day may be an attacker",
      },
      {
        who: "jonas",
        text: "Finds the unlock at the audit",
        sometimes: "If it was a compromise",
        pain: "Too late",
      },
      { who: "lars", text: "Writes it up", min: 10 },
      { who: "mia", text: "Waits, answers, tries again", min: 10 },
    ],
    with: [
      { who: "mia", text: "Describes it in the Assistant", min: 2 },
      { who: "firstline", text: "Reads her record: 2 lockouts in 24 hours" },
      {
        who: "firstline",
        text: "Rule SEC-04, in code: never a routine unlock",
      },
      {
        who: "firstline",
        text: "Fills in the ticket for Security, says who has it",
      },
      { who: "mia", text: "Confirms the ticket", min: 1, decides: true },
      {
        who: "lars",
        text: "Reviews the evidence, approves the route",
        min: 20,
        decides: true,
      },
      {
        who: "jonas",
        text: "Takes the case with everything attached",
        sometimes: "Only a possible compromise",
      },
    ],
  },
  {
    id: "morning",
    label: "Lars clears the morning queue",
    owner: "lars",
    example:
      "12 tickets came in overnight, and the SLA clock is running on each.",
    names: { mia: { name: "Employees", role: "12, each like Mia" } },
    leadToday: "The whole morning, into the afternoon",
    leadWith: "9 ready by 9:00, 3 never queued",
    today: [
      {
        who: "mia",
        text: "12 employees open tickets overnight, then wait",
        min: 240,
        pain: "20 minutes each, mostly waiting",
      },
      {
        who: "lars",
        text: "Reads, looks up and classifies all 12",
        min: 60,
        pain: "An hour before any fixing",
      },
      {
        who: "lars",
        text: "Chases people for what's missing",
        min: 60,
        wait: "replies through the morning",
      },
      {
        who: "lars",
        text: "Diagnoses and fixes them one by one",
        min: 240,
        pain: "3 were in a playbook employees could follow",
      },
      { who: "lars", text: "Writes each one up", min: 60 },
      {
        who: "petra",
        text: "Builds the week's SLA report by hand",
        min: 60,
        pain: "Can't tell which tickets needed the desk",
      },
    ],
    with: [
      {
        who: "mia",
        text: "12 employees describe theirs in the Assistant",
        min: 39,
      },
      {
        who: "firstline",
        text: "Closes 3 in the chat with a playbook's steps",
      },
      {
        who: "firstline",
        text: "Fills in the other 9: who, what, checks run, a proposed fix",
      },
      {
        who: "lars",
        text: "Approves or corrects 9 proposals, fixes what needs him",
        min: 180,
        decides: true,
      },
      {
        who: "firstline",
        text: "Logs every decision and the minutes it saved",
      },
      {
        who: "petra",
        text: "Reads the hours given back and what's still slow",
        min: 15,
      },
    ],
  },
];

/** Hands-on minutes, by person, over the steps that always happen. */
export function minutesBy(steps: Step[], who: Actor): number {
  return steps
    .filter((s) => s.who === who && !s.sometimes)
    .reduce((sum, s) => sum + (s.min ?? 0), 0);
}

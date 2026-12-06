/** The dashboard's four groups, their views, the tabs inside a view, and each
 * one's link. `docs/DEMO.md` says why there are few views and depth sits in tabs. */

export const groups = [
  {
    id: "start",
    label: "Start here",
    views: [
      {
        id: "intro",
        label: "The idea",
        question:
          "What does a desk do without AI, and what do we claim FirstLine changes?",
        tabs: [],
      },
      {
        id: "roi",
        label: "ROI Calculator",
        question:
          "At your desk's numbers, what does it give back to employees and the desk, against what it costs?",
        tabs: [],
      },
    ],
  },
  {
    id: "try",
    label: "Try it",
    views: [
      {
        id: "assistant",
        label: "Assistant",
        question:
          "Ask as an employee would: what can it close, and what goes to a technician?",
        tabs: [],
      },
      {
        id: "queue",
        label: "Queue",
        question:
          "What does a technician see, and decide, when a ticket reaches them?",
        tabs: [],
      },
    ],
  },
  {
    id: "results",
    label: "Is it worth it?",
    views: [
      {
        id: "evaluation",
        label: "Evaluation",
        question: "How often does it decide right, and what is that worth?",
        tabs: [],
      },
      {
        id: "models",
        label: "Models",
        question: "Which model should it run on, at what price, and where?",
        tabs: [],
      },
    ],
  },
  {
    id: "inside",
    label: "How does it work?",
    views: [
      {
        id: "how",
        label: "The agent",
        question:
          "What's inside: the route, search, the model call, tools and rules, and where it runs.",
        tabs: [
          { id: "inside", label: "Inside" },
          { id: "architecture", label: "Architecture" },
        ],
      },
      {
        id: "knowledge",
        label: "Knowledge base",
        question:
          "What does the agent know, does search find it, and where are the gaps?",
        tabs: [
          { id: "wiki", label: "Wiki" },
          { id: "retrieval", label: "Retrieval" },
          { id: "tickets", label: "Tickets" },
        ],
      },
      {
        id: "safety",
        label: "Safety",
        question: "Can it do something dangerous?",
        tabs: [],
      },
      {
        id: "audit",
        label: "Audit trail",
        question:
          "Who decided what, on what evidence, and which data left the building?",
        tabs: [],
      },
    ],
  },
] as const;

export type Group = (typeof groups)[number];
export type GroupId = Group["id"];
export type View = Group["views"][number];
export type ViewId = View["id"];
export type TabId = View["tabs"][number]["id"];

const VIEW_PARAM = "view";
const TAB_PARAM = "tab";
const views: View[] = [];
for (const g of groups) views.push(...g.views);

/** Links from before the views were merged, so a shared one still opens. */
const MOVED: Partial<Record<string, [ViewId, TabId?]>> = {
  money: ["roi"],
  cockpit: ["roi"],
  business: ["roi"],
  evidence: ["evaluation"],
  evaluations: ["evaluation"],
  playbooks: ["knowledge", "wiki"],
  workflow: ["how"],
  harness: ["how"],
  tickets: ["knowledge", "tickets"],
  retrieval: ["knowledge", "retrieval"],
  architecture: ["how", "architecture"],
  traces: ["audit"],
};

export const isView = (value: string | null): value is ViewId =>
  views.some((v) => v.id === value);

const viewOf = (view: ViewId): View =>
  views.find((v) => v.id === view) ?? views[0];

export const labelOf = (view: ViewId): string => viewOf(view).label;

/** The question a view answers, under its title. */
export const questionOf = (view: ViewId): string => viewOf(view).question;

export const tabsOf = (view: ViewId): readonly { id: TabId; label: string }[] =>
  viewOf(view).tabs;

export function groupOf(view: ViewId): Group {
  return groups.find((g) => g.views.some((v) => v.id === view)) ?? groups[0];
}

/** The view a link opens: its `view`, or where an old view moved, or the
 * Assistant, where an employee starts and the story does. */
export function viewFrom(search: string): ViewId {
  const params = new URLSearchParams(search);
  const named = params.get(VIEW_PARAM);
  if (isView(named)) return named;
  const moved = MOVED[named ?? ""];
  if (moved) return moved[0];
  return "assistant";
}

/** The tab a link opens inside its view: its `tab`, or where an old view moved,
 * or the view's first tab. Undefined for a view with none. */
export function tabFrom(search: string): TabId | undefined {
  const params = new URLSearchParams(search);
  const view = viewFrom(search);
  const tabs = tabsOf(view);
  const named = params.get(TAB_PARAM);
  const moved = MOVED[params.get(VIEW_PARAM) ?? ""]?.[1];
  return (
    tabs.find((t) => t.id === named)?.id ??
    tabs.find((t) => t.id === moved)?.id ??
    tabs.at(0)?.id
  );
}

/** The link to a view, or a tab in it, keeping the rest of the address, such as
 * a paused run. */
export function linkTo(view: ViewId, search: string, tab?: TabId): string {
  const params = new URLSearchParams(search);
  params.set(VIEW_PARAM, view);
  if (tab) params.set(TAB_PARAM, tab);
  else params.delete(TAB_PARAM);
  return `?${params.toString()}`;
}

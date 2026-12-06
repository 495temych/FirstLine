import { DEMO } from "./demo";
import {
  Breadcrumb,
  BreadcrumbItem,
} from "@/components/base/breadcrumb/breadcrumb";
import { IconButton } from "@/components/base/buttons/icon-button";
import { useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { api } from "./api";
import { Assistant } from "./Assistant";
import { RoiPage } from "./RoiPage";
import { EvaluationPage, ModelsPage } from "./EvaluationPage";
import { Architecture } from "./Architecture";
import { Audit } from "./Audit";
import { Internals } from "./Internals";
import { Icon, ICONS } from "./icons";
import { Intro } from "./Intro";
import { KnowledgePage } from "./KnowledgeBase";
import {
  groupOf,
  groups,
  labelOf,
  linkTo,
  questionOf,
  tabFrom,
  tabsOf,
  viewFrom,
  type TabId,
  type ViewId,
} from "./nav";
import { OpenInQueue } from "./openInQueue";
import { Queue } from "./Queue";
import { Retrieval } from "./Retrieval";
import { Safety } from "./Safety";
import { Tour } from "./Tour";
import { useLoad } from "./useLoad";
import { useTheme } from "./theme";
import { useIndicator } from "./motion/useIndicator";

/** A link to a view that opens without reloading the page. */
function ViewLink({
  view,
  tab,
  current,
  go,
  children,
}: Readonly<{
  view: ViewId;
  tab?: TabId;
  current: boolean;
  go: (view: ViewId, tab?: TabId) => void;
  children: ReactNode;
}>) {
  return (
    <a
      href={linkTo(view, window.location.search, tab)}
      aria-current={current ? "page" : undefined}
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

/** The sidebar: every group and its views, and the model the agent runs on. */
function Sidebar(
  props: Readonly<{ view: ViewId; go: (view: ViewId, tab?: TabId) => void }>,
) {
  const { data: health } = useLoad(api.health);
  return (
    <>
      <nav className="side-nav" aria-label="Views">
        {groups.map((g) => (
          <div key={g.id} className="nav-group">
            <p className="nav-group-name" id={`group-${g.id}`}>
              {g.label}
            </p>
            <ul aria-labelledby={`group-${g.id}`}>
              {g.views.map((v) => (
                <li key={v.id}>
                  <ViewLink
                    view={v.id}
                    current={v.id === props.view}
                    go={props.go}
                  >
                    <Icon name={v.id} />
                    {v.label}
                  </ViewLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <div className="side-foot">
        <p>
          <strong>CorpLabs AG</strong>
          Service desk, Zürich
        </p>
        {health?.model && (
          <p className="side-model">
            Runs on <strong>{health.model}</strong>
          </p>
        )}
      </div>
    </>
  );
}

/** Light or dark, as a switch in the header, the way Foundry shows its own. */
function ThemeSwitch() {
  const [theme, setTheme] = useTheme();
  return (
    <label className="theme-switch">
      <input
        type="checkbox"
        role="switch"
        checked={theme === "dark"}
        onChange={(event) => {
          setTheme(event.target.checked ? "dark" : "light");
        }}
      />
      <span className="theme-track" aria-hidden="true" />
      <span className="theme-label">Dark mode</span>
    </label>
  );
}

/** The tabs inside a view, each its own link. */
function Tabs(
  props: Readonly<{
    view: ViewId;
    tab?: TabId;
    go: (view: ViewId, tab?: TabId) => void;
  }>,
) {
  const tabs = tabsOf(props.view);
  const row = useIndicator<HTMLElement>('a[aria-current="page"]', props.tab);
  if (tabs.length === 0) return null;
  return (
    <nav
      className="view-tabs"
      ref={row}
      aria-label={`${labelOf(props.view)} tabs`}
    >
      <span className="tab-indicator" aria-hidden="true" />
      {tabs.map((t) => (
        <ViewLink
          key={t.id}
          view={props.view}
          tab={t.id}
          current={t.id === props.tab}
          go={props.go}
        >
          {t.label}
        </ViewLink>
      ))}
    </nav>
  );
}

/** What a view, or the tab open in it, shows. The Assistant and the Queue stay
 * mounted, so a paused run or a running batch survives a switch. */
function Page({
  view,
  tab,
  go,
}: Readonly<{
  view: ViewId;
  tab?: TabId;
  go: (view: ViewId, tab?: TabId) => void;
}>) {
  switch (view) {
    case "intro":
      return <Intro go={go} />;
    case "roi":
      return <RoiPage />;
    case "evaluation":
      return <EvaluationPage />;
    case "models":
      return <ModelsPage />;
    case "how":
      return tab === "architecture" ? <Architecture /> : <Internals />;
    case "knowledge":
      return tab === "retrieval" ? <Retrieval /> : <KnowledgePage tab={tab} />;
    case "safety":
      return <Safety />;
    case "audit":
      return <Audit />;
    default:
      return null;
  }
}

export function App() {
  const [view, setView] = useState<ViewId>(() =>
    viewFrom(window.location.search),
  );
  const [tab, setTab] = useState<TabId | undefined>(() =>
    tabFrom(window.location.search),
  );
  const [menu, setMenu] = useState(false);
  // A ticket to open on the Queue's board, such as one the Assistant just sent.
  const [focus, setFocus] = useState<string>();
  const group = groupOf(view);

  useEffect(() => {
    const back = () => {
      setView(viewFrom(window.location.search));
      setTab(tabFrom(window.location.search));
    };
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
    };
  }, []);

  const go = (next: ViewId, nextTab?: TabId) => {
    const href = linkTo(next, window.location.search, nextTab);
    window.history.pushState(null, "", href);
    setView(next);
    setTab(tabFrom(href));
    setMenu(false);
  };

  const openInQueue = (ticketId: string) => {
    setFocus(ticketId);
    go("queue");
  };

  return (
    <OpenInQueue.Provider value={openInQueue}>
      <div className="app">
        <header className="topbar">
          <IconButton
            className="menu-button min-[56.0625rem]:hidden"
            icon={ICONS[menu ? "close" : "menu"]}
            aria-label="Menu"
            aria-expanded={menu}
            aria-controls="sidebar"
            onClick={() => {
              setMenu(!menu);
            }}
          />
          <p className="brand">
            <span className="brand-mark" aria-hidden="true">
              FL
            </span>
            FirstLine
          </p>
          {DEMO && (
            <p
              className="demo-badge"
              title="Synthetic data and recorded runs. Nothing is sent to a model, and nothing changes anywhere."
            >
              Demo · recorded runs
            </p>
          )}
          <Breadcrumb className="crumbs">
            <BreadcrumbItem
              onClick={() => {
                go(group.views[0].id);
              }}
            >
              {group.label}
            </BreadcrumbItem>
            <BreadcrumbItem current>{labelOf(view)}</BreadcrumbItem>
          </Breadcrumb>
          <Tour go={go} />
          <ThemeSwitch />
        </header>
        <aside className="sidebar" data-open={menu} id="sidebar">
          <Sidebar view={view} go={go} />
        </aside>
        <div className="workspace">
          <main>
            <header className="page-head">
              <h1>{labelOf(view)}</h1>
              <p>{questionOf(view)}</p>
            </header>
            <Tabs view={view} tab={tab} go={go} />
            <div hidden={view !== "assistant"}>
              <Assistant />
            </div>
            <div hidden={view !== "queue"}>
              <Queue focus={focus} />
            </div>
            <Page view={view} tab={tab} go={go} />
          </main>
        </div>
      </div>
    </OpenInQueue.Provider>
  );
}

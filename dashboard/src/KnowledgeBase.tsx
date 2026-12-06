import { useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api } from "./api";
import { pathLabels } from "./format";
import type {
  Article,
  Cause,
  Gap,
  Knowledge,
  Playbook,
  Tally,
  Use,
} from "./inside";
import type { TabId } from "./nav";
import { Tickets } from "./Tickets";
import { useLoad } from "./useLoad";
import { Badge } from "./motion/Badge";
import { Loading } from "./motion/Loading";

/** Below this share an article is marked weak, so it stands out in the list. */
const WEAK = 0.6;

const ofN = (t: Tally) => `${t.right.toString()} of ${t.n.toString()}`;

function Tallied({ tally }: Readonly<{ tally: Tally | null }>) {
  if (!tally) return <Badge>no record</Badge>;
  return (
    <Badge tone={tally.right / tally.n < WEAK ? "warn" : "good"}>
      {ofN(tally)}
    </Badge>
  );
}

const MEASURE: Record<Use["measure"], (u: Use) => string> = {
  found: (u) => `Found by search on ${u.count.toString()} tickets`,
  checks: (u) =>
    u.count === 0 ? "No check run" : `${u.count.toString()} checks run`,
  named: (u) =>
    `A cause named on ${u.count.toString()} tickets, the right one on ${(u.right ?? 0).toString()}`,
  proposed: (u) =>
    `Proposed on ${u.count.toString()} tickets, right on ${(u.right ?? 0).toString()}`,
  escalated: (u) =>
    `Escalated ${u.count.toString()} tickets, right on ${(u.right ?? 0).toString()}`,
};

function Byline({
  owner,
  reviewed,
}: Readonly<{ owner: string | null; reviewed: string | null }>) {
  if (!owner && !reviewed) return null;
  return (
    <p className="quiet wiki-byline">
      {owner && `Owned by ${owner}`}
      {owner && reviewed && " · "}
      {reviewed && `reviewed ${reviewed}`}
    </p>
  );
}

function Text({ body }: Readonly<{ body: string }>) {
  return (
    <div className="prose kb-text">
      <Markdown remarkPlugins={[remarkGfm]}>{body}</Markdown>
    </div>
  );
}

function Leads({ cause }: Readonly<{ cause: Cause }>) {
  return (
    <span className="kb-leads">
      {cause.paths.map((p) => (
        <span key={p} className={`path-tag path-${p}`}>
          {pathLabels[p] ?? p}
        </span>
      ))}
      {[...cause.tools, ...cause.queues].map((name) => (
        <code key={name}>{name}</code>
      ))}
    </span>
  );
}

function Causes({
  title,
  causes,
  counted,
}: Readonly<{ title: string; causes: Cause[]; counted: boolean }>) {
  return (
    <div className="table-scroll">
      <table className="layers kb-causes" aria-label={`Causes in ${title}`}>
        <thead>
          <tr>
            <th scope="col">Cause</th>
            <th scope="col">Leads to</th>
            {counted && <th scope="col">Named, right</th>}
          </tr>
        </thead>
        <tbody>
          {causes.map((c) => (
            <tr key={c.id}>
              <th scope="row">{c.name}</th>
              <td>
                <Leads cause={c} />
              </td>
              {counted && (
                <td>{`${c.named.toString()}, ${c.right.toString()}`}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlaybookPage({ book }: Readonly<{ book: Playbook }>) {
  return (
    <>
      <h3 className="wiki-title">{book.title}</h3>
      <Byline owner={book.owner} reviewed={book.reviewed} />
      <p className="wiki-record">
        {book.record
          ? `Right in full on ${book.record.right.toString()} of its ${book.record.n.toString()} development tickets.`
          : "No tickets of its own are labelled yet, so it has no record."}
      </p>
      {book.causes.length > 0 && (
        <Causes
          title={book.title}
          causes={book.causes}
          counted={!!book.record}
        />
      )}
      {book.sections.map((s) => (
        <section
          key={s.title}
          className="wiki-section"
          aria-label={`${book.title}: ${s.title}`}
        >
          <div className="wiki-section-head">
            <h4>{s.title}</h4>
            {s.use && (
              <span className="quiet">{MEASURE[s.use.measure](s.use)}</span>
            )}
          </div>
          <Text body={s.body} />
        </section>
      ))}
    </>
  );
}

function GapPage({ gap }: Readonly<{ gap: Gap }>) {
  const r = gap.record;
  return (
    <>
      <h3 className="wiki-title">{gap.name}</h3>
      <p className="wiki-record">
        No article yet.{" "}
        {r
          ? `On ${r.n.toString()} unfamiliar tickets the Queue escalated ${r.escalated.toString()} and sent ${r.right_team.toString()} to the right team.`
          : "It has no unfamiliar tickets in a run yet."}
      </p>
      {gap.causes.length > 0 && (
        <>
          <p>What the labels say it should lead to:</p>
          <Causes title={gap.name} causes={gap.causes} counted={false} />
        </>
      )}
    </>
  );
}

function ArticlePage({ article }: Readonly<{ article: Article }>) {
  return (
    <>
      <h3 className="wiki-title">{article.title}</h3>
      <Byline owner={article.owner} reviewed={article.reviewed} />
      <Text body={article.body} />
    </>
  );
}

type Entry =
  | { kind: "playbook"; item: Playbook }
  | { kind: "gap"; item: Gap }
  | { kind: "article"; item: Article };

const keyOf = (e: Entry) =>
  e.kind === "gap" ? `gap-${e.item.family}` : e.item.id;

const titleOf = (e: Entry) => (e.kind === "gap" ? e.item.name : e.item.title);

function Item({
  entry,
  chosen,
  pick,
}: Readonly<{ entry: Entry; chosen: boolean; pick: (key: string) => void }>) {
  return (
    <li>
      <button
        type="button"
        className="wiki-item"
        aria-current={chosen ? "page" : undefined}
        onClick={() => {
          pick(keyOf(entry));
        }}
      >
        <span>{titleOf(entry)}</span>
        {entry.kind === "playbook" && <Tallied tally={entry.item.record} />}
        {entry.kind === "gap" && (
          <Badge tone="warn">
            {entry.item.record
              ? `${entry.item.record.right_team.toString()} of ${entry.item.record.n.toString()} routed`
              : "gap"}
          </Badge>
        )}
      </button>
    </li>
  );
}

function List({
  label,
  entries,
  chosen,
  pick,
}: Readonly<{
  label: string;
  entries: Entry[];
  chosen: string;
  pick: (key: string) => void;
}>) {
  if (entries.length === 0) return null;
  return (
    <>
      <h3 className="wiki-group">{label}</h3>
      <ul>
        {entries.map((e) => (
          <Item
            key={keyOf(e)}
            entry={e}
            chosen={keyOf(e) === chosen}
            pick={pick}
          />
        ))}
      </ul>
    </>
  );
}

function Answer({ data }: Readonly<{ data: Knowledge }>) {
  const weakest = data.playbooks.find((b) => b.record);
  const gap = data.gaps.find((g) => g.record);
  return (
    <section className="how-goal" aria-labelledby="kb-answer">
      <h2 id="kb-answer">
        {weakest?.record
          ? `${data.playbooks.length.toString()} playbooks teach the Queue. It's weakest on ${weakest.title}, right on ${ofN(weakest.record)} tickets`
          : `${data.playbooks.length.toString()} playbooks teach the Queue, with no run to say how each does yet`}
        {gap?.record
          ? `, and ${gap.name} has no article: escalated ${gap.record.escalated.toString()} of ${gap.record.n.toString()} times, to the right team ${gap.record.right_team.toString()}.`
          : "."}
      </h2>
      <p className="quiet">
        Counts from the Queue&apos;s newest full development run,{" "}
        <code>{data.source ?? "none yet"}</code>
        {data.unseen_source && (
          <>
            , and its unfamiliar problems, <code>{data.unseen_source}</code>
          </>
        )}
        . Evaluation has margins and money; held-out tickets never appear here.
      </p>
    </section>
  );
}

/** The knowledge base as the engineers' wiki: every article with its owner and how
 * the Queue did on it, weakest first, the families with no article, and the
 * policies and references, each read in full. */
export function KnowledgeBase() {
  const { data, error } = useLoad(api.knowledge);
  const [chosen, setChosen] = useState<string | null>(null);
  const pick = (key: string) => {
    setChosen(key);
    const page = document.getElementById("wiki-page");
    if (page && "scrollIntoView" in page) {
      page.scrollIntoView({ block: "nearest" });
    }
  };
  if (error) {
    return (
      <p className="notice alert" role="alert">
        {error}
      </p>
    );
  }
  if (!data) return <Loading label="Loading the knowledge base" />;
  const books: Entry[] = data.playbooks.map((item) => ({
    kind: "playbook",
    item,
  }));
  const gaps: Entry[] = data.gaps.map((item) => ({ kind: "gap", item }));
  const articles: Entry[] = data.articles.map((item) => ({
    kind: "article",
    item,
  }));
  const all = [...books, ...gaps, ...articles];
  const current = all.find((e) => keyOf(e) === chosen) ?? all.at(0);
  return (
    <div className="kb">
      <Answer data={data} />
      <div className="wiki">
        <nav className="wiki-list" aria-label="Articles">
          <List
            label="Playbooks, weakest first"
            entries={books}
            chosen={current ? keyOf(current) : ""}
            pick={pick}
          />
          <List
            label="Gaps: no article"
            entries={gaps}
            chosen={current ? keyOf(current) : ""}
            pick={pick}
          />
          <List
            label="Policies and reference"
            entries={articles}
            chosen={current ? keyOf(current) : ""}
            pick={pick}
          />
        </nav>
        {current && (
          <article
            id="wiki-page"
            className="wiki-page"
            aria-label={titleOf(current)}
          >
            {current.kind === "playbook" && (
              <PlaybookPage book={current.item} />
            )}
            {current.kind === "gap" && <GapPage gap={current.item} />}
            {current.kind === "article" && (
              <ArticlePage article={current.item} />
            )}
          </article>
        )}
      </div>
    </div>
  );
}

/** Knowledge base: the wiki, and the tickets the playbooks were written from. */
export function KnowledgePage({ tab }: Readonly<{ tab?: TabId }>) {
  if (tab === "tickets") return <Tickets />;
  return <KnowledgeBase />;
}

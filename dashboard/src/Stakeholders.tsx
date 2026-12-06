/* The people FirstLine is for, after FinLens's stakeholder map: who has the
   problem, who solves it, who owns the service, and who must let it run. Pick
   one to read their week: what they do and what gets in the way. What FirstLine
   gives each of them comes after the process. */
import { useState, type MouseEvent } from "react";
import { labelOf, linkTo, type TabId, type ViewId } from "./nav";
import { Portrait } from "./Portrait";
import { PEOPLE, STANCES, type Person, type Stance } from "./story";

type Go = (view: ViewId, tab?: TabId) => void;

const COLUMNS: Stance[] = ["asks", "answers", "owns"];

function Chip({
  p,
  picked,
  onPick,
}: Readonly<{ p: Person; picked: boolean; onPick: () => void }>) {
  return (
    <button
      type="button"
      className="person-chip"
      aria-pressed={picked}
      onClick={onPick}
    >
      <Portrait who={p.id} size={44} />
      <span>
        <b>{p.name}</b>
        <small>{p.role}</small>
        <small className="quiet">{p.count}</small>
      </span>
    </button>
  );
}

function List({ title, items }: Readonly<{ title: string; items: string[] }>) {
  return (
    <div className="person-list">
      <h4>{title}</h4>
      <ul>
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </div>
  );
}

function Detail({ p, go }: Readonly<{ p: Person; go: Go }>) {
  return (
    <article
      className="person-detail"
      aria-label={`${p.name}'s week`}
      aria-live="polite"
    >
      <header>
        <Portrait who={p.id} size={64} />
        <div>
          <h3>
            {p.name} <small>{p.role}</small>
          </h3>
          <blockquote>&ldquo;{p.quote}&rdquo;</blockquote>
        </div>
      </header>
      <p>{p.story}</p>
      <div className="person-lists">
        <List title="What they do" items={p.job} />
        <List title="What gets in the way" items={p.pains} />
      </div>
      <p className="person-views">
        Where to see it:{" "}
        {p.views.map((v, i) => (
          <span key={v}>
            {i > 0 && " · "}
            <a
              href={linkTo(v, window.location.search)}
              onClick={(event: MouseEvent) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                event.preventDefault();
                go(v);
              }}
            >
              {labelOf(v)}
            </a>
          </span>
        ))}
      </p>
    </article>
  );
}

export function Stakeholders({ go }: Readonly<{ go: Go }>) {
  const [picked, setPicked] = useState<Person["id"]>("mia");
  const person = PEOPLE.find((p) => p.id === picked) ?? PEOPLE[0];
  const chip = (p: Person) => (
    <Chip
      key={p.id}
      p={p}
      picked={p.id === picked}
      onPick={() => {
        setPicked(p.id);
      }}
    />
  );
  return (
    <div className="people">
      <div className="people-map">
        {COLUMNS.map((stance, i) => (
          <section key={stance} className="people-col">
            <h3>
              <span className="people-step">{i + 1}</span>
              {STANCES[stance].label}
              <small>{STANCES[stance].note}</small>
            </h3>
            {PEOPLE.filter((p) => p.stance === stance).map(chip)}
          </section>
        ))}
        <section className="people-guard">
          <h3>
            {STANCES.guards.label}
            <small>{STANCES.guards.note}, over all three</small>
          </h3>
          {PEOPLE.filter((p) => p.stance === "guards").map(chip)}
        </section>
      </div>
      <Detail p={person} go={go} />
    </div>
  );
}

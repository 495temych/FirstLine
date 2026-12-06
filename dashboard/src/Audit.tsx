/* The audit trail, for Jonas, who must let FirstLine run: every decision on the
   Queue's record, who proposed it, which rule stepped in, who decided and what
   ran, which model read the ticket and where it runs. A table of decisions, as
   Foundry lists runs, and the one picked opened beside it as a chain of custody.
   What the model read is shown after Kokonut UI's AI Redact: each personal
   detail a chip, masked until asked for. The trace below it is TraceView, after
   Kokonut's AI Tool Calls. The requester is a role and a pseudonym, never a name
   (docs/SWISS.md). */
import { useState } from "react";
import {
  RiEyeLine,
  RiEyeOffLine,
  RiFileShield2Line,
  RiMapPinLine,
} from "@remixicon/react";
import { api } from "./api";
import type { AuditEntry, AuditView, TextPiece } from "./auditView";
import { dateTime, pathLabels, seconds } from "./format";
import { Badge, type Tone } from "./motion/Badge";
import { Loading } from "./motion/Loading";
import { Pills } from "./Pills";
import { Figure, Figures, Slide } from "./Slide";
import { TraceView } from "./TraceView";
import { useLoad } from "./useLoad";

const FILTERS = ["all", "guarded", "overridden", "abroad", "waiting"] as const;
type Filter = (typeof FILTERS)[number];

const FILTER_LABELS: Record<Filter, string> = {
  all: "All",
  guarded: "Touched access",
  overridden: "Overridden",
  abroad: "Left Switzerland",
  waiting: "Waiting",
};

const KEEP: Record<Filter, (e: AuditEntry) => boolean> = {
  all: () => true,
  guarded: (e) => e.guarded,
  overridden: (e) => e.person !== null && e.person.verdict !== "approved",
  abroad: (e) => !e.model.local,
  waiting: (e) => e.person === null,
};

const VERDICTS: Record<string, { label: string; tone: Tone }> = {
  approved: { label: "Approved", tone: "good" },
  corrected: { label: "Corrected", tone: "warn" },
  rejected: { label: "Rejected", tone: "bad" },
};

const KIND_LABELS: Record<NonNullable<TextPiece["kind"]>, string> = {
  name: "Name",
  email: "Email",
  "employee id": "Employee id",
  "ip address": "IP address",
};

/** Where the model that read a ticket runs, in a phrase. */
function regionOf(model: AuditEntry["model"]): string {
  if (model.local) return "on the owner's PC, so it never left the building";
  if (model.region === "unconfirmed") return "where its host is unconfirmed";
  return `in the ${model.region}`;
}

function Person({ entry }: Readonly<{ entry: AuditEntry }>) {
  if (!entry.person) return <Badge tone="warn">Waiting</Badge>;
  const verdict = VERDICTS[entry.person.verdict];
  return <Badge tone={verdict.tone}>{verdict.label}</Badge>;
}

function Proposed({ entry }: Readonly<{ entry: AuditEntry }>) {
  const target = entry.proposed.tool ?? entry.proposed.queue;
  return (
    <span className="audit-proposed">
      <span className={`lozenge path-${entry.proposed.path}`}>
        {pathLabels[entry.proposed.path] ?? entry.proposed.path}
      </span>
      {target && <code>{target}</code>}
    </span>
  );
}

function Lede({ view }: Readonly<{ view: AuditView }>) {
  const c = view.counts;
  const personal = view.entries.reduce(
    (n, e) => n + e.read.filter((p) => p.kind).length,
    0,
  );
  return (
    <Slide
      id="audit-answer"
      kicker="Who decided"
      title={`${String(c.by_person)} of ${String(c.decisions)} decisions were made by a person, and nothing ran before one was`}
      basis={`Counted from the Queue's record: ${String(c.decisions)} decisions, the desk's batches and the Assistant's hand-overs. Each requester is a role and a pseudonym.`}
    >
      <Figures>
        <Figure
          value={String(c.overridden)}
          label="Overridden by a technician, corrected or rejected"
        />
        <Figure
          value={`${String(c.guarded_by_person)} of ${String(c.guarded)}`}
          label="Touched access or security, and decided by a person"
        />
        <Figure
          value={`${String(c.abroad)} of ${String(c.decisions)}`}
          label="Read by a model outside Switzerland"
        />
        <Figure
          value={String(personal)}
          label="Personal details in the tickets the model read"
        />
      </Figures>
    </Slide>
  );
}

function Table({
  entries,
  picked,
  onPick,
}: Readonly<{
  entries: AuditEntry[];
  picked: AuditEntry | undefined;
  onPick: (id: string) => void;
}>) {
  return (
    <div className="table-scroll tall">
      <table className="audit-table">
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Ticket</th>
            <th scope="col">Requester</th>
            <th scope="col">Agent proposed</th>
            <th scope="col">Person</th>
            <th scope="col">Model</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id} data-selected={e === picked}>
              <td className="nowrap">{dateTime(e.at)}</td>
              <td className="audit-id">
                <button
                  type="button"
                  className="link"
                  aria-pressed={e === picked}
                  onClick={() => {
                    onPick(e.id);
                  }}
                >
                  {e.id}
                </button>
                {e.guarded && (
                  <RiFileShield2Line
                    className="audit-guard"
                    aria-label="Touched access or security"
                    role="img"
                  />
                )}
              </td>
              <td>
                <span className="audit-who">{e.requester.pseudonym}</span>
                <small>{e.requester.role}</small>
              </td>
              <td>
                <Proposed entry={e} />
                {e.rule && (
                  <code className="audit-rule-code">Rule {e.rule.name}</code>
                )}
              </td>
              <td>
                <Person entry={e} />
              </td>
              <td>
                <span className="audit-model">
                  {e.model.label ?? "Unknown"}
                </span>
                <small>{e.model.local ? "Local" : e.model.region}</small>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Names each personal detail by its kind and number, the same number for the
 * same value wherever it appears in one ticket: Name 1, Email 1. */
function labeller() {
  const seen = new Map<string, string>();
  const counts: Partial<Record<string, number>> = {};
  return (piece: TextPiece & { kind: NonNullable<TextPiece["kind"]> }) => {
    const key = `${piece.kind}:${piece.text}`;
    let label = seen.get(key);
    if (!label) {
      counts[piece.kind] = (counts[piece.kind] ?? 0) + 1;
      label = `${KIND_LABELS[piece.kind]} ${String(counts[piece.kind])}`;
      seen.set(key, label);
    }
    return label;
  };
}

type Label = ReturnType<typeof labeller>;

/** Text with its personal details as chips, after Kokonut UI's AI Redact:
 * masked by their kind until asked for. */
function Masked({
  pieces,
  shown,
  label,
}: Readonly<{ pieces: TextPiece[]; shown: boolean; label: Label }>) {
  return pieces.map((piece, i) => {
    const key = `${String(i)}-${piece.text}`;
    if (!piece.kind) return <span key={key}>{piece.text}</span>;
    const name = label({ ...piece, kind: piece.kind });
    return (
      <mark key={key} className="redact-chip" title={name}>
        {shown ? piece.text : name}
      </mark>
    );
  });
}

/** The ticket's text as the model read it, and where that model runs. */
function Read({
  entry,
  shown,
  label,
}: Readonly<{ entry: AuditEntry; shown: boolean; label: Label }>) {
  const marked = entry.read.filter((p) => p.kind).length;
  return (
    <section className="audit-read" aria-labelledby="audit-read">
      <h3 id="audit-read">What the model read</h3>
      <p className="audit-text">
        <Masked pieces={entry.read} shown={shown} label={label} />
      </p>
      <p className="quiet">
        <RiMapPinLine aria-hidden="true" /> Read by{" "}
        <strong>{entry.model.label ?? "an unknown model"}</strong>{" "}
        {regionOf(entry.model)}, with what its lookups returned, such as the
        requester&apos;s record.{" "}
        {marked === 0
          ? "The text held no personal details we mark."
          : `${String(marked)} personal details were in the text. The trace masks emails, employee ids and IP addresses, not yet names.`}
      </p>
    </section>
  );
}

/** What the technician decided, or that nothing has run without one. */
function Decided({ entry }: Readonly<{ entry: AuditEntry }>) {
  if (!entry.person) {
    return (
      <span>Nothing has run, and nothing will until a person decides.</span>
    );
  }
  return (
    <>
      <Person entry={entry} />
      {entry.person.note && <span>&ldquo;{entry.person.note}&rdquo;</span>}
      <span className="quiet">
        In {seconds(entry.person.seconds)}.{" "}
        {entry.person.outcome ?? "Nothing ran."}
      </span>
    </>
  );
}

/** What happened to one ticket, in order: arrived, proposed, checked, decided. */
function Custody({
  entry,
  shown,
  label,
}: Readonly<{ entry: AuditEntry; shown: boolean; label: Label }>) {
  const from =
    entry.origin === "assistant"
      ? "Opened in the Assistant, once the employee confirmed it"
      : "Arrived in the desk's overnight batch";
  const reasoning = entry.proposed.reasoning;
  return (
    <ol className="audit-chain">
      <li>
        <b>{from}</b>
        <span>
          From {entry.requester.pseudonym}, {entry.requester.role}
        </span>
      </li>
      <li>
        <b>The agent proposed</b>
        <Proposed entry={entry} />
        {entry.proposed.cause && <span>Cause: {entry.proposed.cause}</span>}
        {reasoning.length > 0 && (
          <details className="audit-reasoning">
            <summary>Its reasoning</summary>
            <p>
              <Masked pieces={reasoning} shown={shown} label={label} />
            </p>
          </details>
        )}
      </li>
      <li className={entry.rule ? "audit-rule" : undefined}>
        <b>
          {entry.rule ? "A rule in code stepped in" : "Rules in code passed it"}
        </b>
        {entry.rule && (
          <>
            <span>{entry.rule.reason}</span>
            <code>{entry.rule.code}</code>
          </>
        )}
      </li>
      <li className="audit-gate">
        <b>
          {entry.person ? "A technician decided" : "Waiting for a technician"}
        </b>
        <Decided entry={entry} />
      </li>
    </ol>
  );
}

function Detail({ entry }: Readonly<{ entry: AuditEntry }>) {
  const [shown, setShown] = useState(false);
  const label = labeller();
  const marked = [entry.title, entry.proposed.reasoning, entry.read].some(
    (pieces) => pieces.some((p) => p.kind),
  );
  return (
    <article className="audit-detail" aria-label={`Ticket ${entry.id}`}>
      <header>
        <p className="quiet">
          <code>{entry.id}</code>
          {entry.guarded && (
            <Badge tone="warn">Touched access or security</Badge>
          )}
          {marked && (
            <button
              type="button"
              className="link audit-reveal"
              aria-pressed={shown}
              onClick={() => {
                setShown(!shown);
              }}
            >
              {shown ? (
                <RiEyeOffLine aria-hidden="true" />
              ) : (
                <RiEyeLine aria-hidden="true" />
              )}
              {shown ? "Mask personal details" : "Show personal details"}
            </button>
          )}
        </p>
        <h3>
          <Masked pieces={entry.title} shown={shown} label={label} />
        </h3>
      </header>
      <Custody entry={entry} shown={shown} label={label} />
      <Read entry={entry} shown={shown} label={label} />
      <section aria-label="Trace">
        <h3>Trace</h3>
        {entry.has_trace ? (
          <TraceView ticketId={entry.id} cost={entry.cost_chf} />
        ) : (
          <p className="quiet">No trace: tracing was off for this run.</p>
        )}
      </section>
    </article>
  );
}

export function Audit() {
  const { data, error } = useLoad(api.audit);
  const [filter, setFilter] = useState<Filter>("all");
  const [picked, setPicked] = useState<string>();
  if (error) {
    return (
      <p className="notice alert" role="alert">
        {error}
      </p>
    );
  }
  if (!data) return <Loading label="Loading the audit trail" />;
  if (data.entries.length === 0) {
    return (
      <p className="notice">
        Nothing on the trail yet. Load a batch in the Queue, and each decision
        lands here with who made it.
      </p>
    );
  }
  const shown = data.entries.filter(KEEP[filter]);
  const entry = shown.find((e) => e.id === picked) ?? shown.at(0);
  return (
    <div className="audit">
      <Lede view={data} />
      <Pills
        legend="Show"
        options={FILTERS}
        value={filter}
        label={(f) =>
          `${FILTER_LABELS[f]} (${String(data.entries.filter(KEEP[f]).length)})`
        }
        onChange={setFilter}
      />
      {shown.length === 0 ? (
        <p className="notice">No decision on the trail matches.</p>
      ) : (
        <div className="audit-grid">
          <Table entries={shown} picked={entry} onPick={setPicked} />
          {entry && <Detail key={entry.id} entry={entry} />}
        </div>
      )}
    </div>
  );
}

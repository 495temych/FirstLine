/* The agent's steps, after Kokonut UI's "AI Tool Calls" (MIT, kokonutui.com):
   a row per call with its tool's icon and a live timer on the one that runs.
   Once the agent decides, the rows fold into one summary line that opens them
   again, and a source chosen under the decision opens them to light its step. */
import { useEffect, useId, useState, type ComponentType } from "react";
import {
  RiArrowDownSLine,
  RiHistoryLine,
  RiLightbulbLine,
  RiSearchLine,
  RiShieldCheckLine,
  RiSignpostLine,
  RiTerminalBoxLine,
  RiToolsLine,
  RiUserSearchLine,
} from "@remixicon/react";
import type { Run } from "./api";
import { summaryOf } from "./evidence";
import {
  checklist,
  spent,
  type Item,
  type ItemKind,
  type ItemState,
} from "./steps";

// What each mark means, for a screen reader.
const SAID: Record<ItemState, string> = {
  done: "Done",
  failed: "Failed or refused",
  running: "Working",
  pending: "Still to come",
  rule: "Changed by a rule",
};

const ICONS: Record<ItemKind, ComponentType<{ className?: string }>> = {
  search: RiSearchLine,
  requester: RiUserSearchLine,
  similar: RiHistoryLine,
  check: RiTerminalBoxLine,
  think: RiLightbulbLine,
  decide: RiSignpostLine,
  rules: RiShieldCheckLine,
  other: RiToolsLine,
};

/** Seconds since each running line was first seen, ticking while any runs. */
function useElapsed(items: Item[]) {
  const running = items
    .filter((item) => item.state === "running")
    .map((item) => item.key)
    .join("|");
  const [starts, setStarts] = useState<Record<string, number>>({});
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => {
      const at = performance.now();
      setStarts((was) => {
        const fresh = running.split("|").filter((key) => !(key in was));
        if (fresh.length === 0) return was;
        return { ...was, ...Object.fromEntries(fresh.map((k) => [k, at])) };
      });
      setNow(at);
    }, 100);
    return () => {
      clearInterval(tick);
    };
  }, [running]);
  return (key: string) => {
    if (!(key in starts)) return 0;
    return Math.max(now - starts[key], 0) / 1000;
  };
}

function Detail({ item }: Readonly<{ item: Item }>) {
  const step = item.step;
  if (!step) return null;
  return (
    <dl className="step-detail">
      <div>
        <dt>Tool</dt>
        <dd>
          <code>{step.tool}</code>
        </dd>
      </div>
      <div>
        <dt>Input</dt>
        <dd>
          <code>{JSON.stringify(step.input)}</code>
        </dd>
      </div>
    </dl>
  );
}

function Check(props: Readonly<{ item: Item; seconds: number; lit: boolean }>) {
  const { item } = props;
  const Icon = ICONS[item.kind];
  const timer =
    item.state === "running" ? `${props.seconds.toFixed(1)} s` : undefined;
  const head = (
    <>
      <Icon className="check-icon" aria-hidden="true" />
      <span className="check-label">{item.label}</span>
      {item.step && <span className="check-spent">{spent(item.step)}</span>}
      {timer && (
        <span className="check-spent" aria-hidden="true">
          {timer}
        </span>
      )}
    </>
  );
  const className = ["check", item.state, props.lit ? "lit" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <li className={className} data-step={item.step?.id}>
      <span className="mark" aria-hidden="true" />
      <span className="sr-only">{SAID[item.state]}: </span>
      {item.step ? (
        <details>
          <summary>{head}</summary>
          <Detail item={item} />
        </details>
      ) : (
        <div className="check-head">{head}</div>
      )}
      {item.result && <p className="check-result">{item.result}</p>}
    </li>
  );
}

/** The agent's steps as stops on one line, which takes the path's colour. */
export function Checklist({ run, lit }: Readonly<{ run: Run; lit?: string }>) {
  const items = checklist(run);
  const elapsed = useElapsed(items);
  const working = run.status === "running";
  const decided = !working && run.path;
  const line = decided ? `path-${run.path}` : "undecided";
  const now = items.find((item) => item.state === "running");
  const listId = useId();
  // Open while it works, folded once it decides, until a person opens it.
  // Synced during render, so a run that loads already decided starts folded.
  const [open, setOpen] = useState(working);
  const [wasWorking, setWasWorking] = useState(working);
  if (wasWorking !== working) {
    setWasWorking(working);
    setOpen(working);
  }
  const shown = open || lit !== undefined;
  return (
    <>
      {working ? (
        <p className="steps-summary" aria-live="polite">
          Working: {now?.label ?? "starting"}
        </p>
      ) : (
        <button
          type="button"
          className="steps-summary steps-toggle"
          aria-expanded={shown}
          aria-controls={listId}
          onClick={() => {
            setOpen(!shown);
          }}
        >
          Used {summaryOf(run, items)}
          <RiArrowDownSLine className="steps-chevron" aria-hidden="true" />
        </button>
      )}
      <ol
        id={listId}
        className={`checklist ${line}`}
        aria-label="The agent's steps"
        hidden={!shown}
      >
        {items.map((item) => (
          <Check
            key={item.key}
            item={item}
            seconds={elapsed(item.key)}
            lit={lit !== undefined && item.step?.id === lit}
          />
        ))}
      </ol>
    </>
  );
}

/* How much of its budget the agent used, after Kokonut UI's "AI Context Meter"
   (MIT, kokonutui.com): a ring with the share of the nearer limit, which opens
   a breakdown by lookup. The loop stops at whichever limit it reaches first,
   the lookups or the francs, so the ring shows the fuller of the two. */
import { useEffect, useId, useRef, useState } from "react";
import type { Run } from "./api";
import { lookupLabel } from "./steps";

export interface Limits {
  lookups?: number;
  chf?: number;
}

function Ring({ share }: Readonly<{ share: number }>) {
  const radius = 6;
  const around = 2 * Math.PI * radius;
  return (
    <svg className="budget-ring" viewBox="0 0 16 16" aria-hidden="true">
      <circle className="budget-track" cx="8" cy="8" r={radius} />
      <circle
        className="budget-fill"
        cx="8"
        cy="8"
        r={radius}
        strokeDasharray={around}
        strokeDashoffset={around * (1 - Math.min(1, share))}
      />
    </svg>
  );
}

/** The level a share reads as: full near the limit, close past 70%. */
function level(share: number): string {
  if (share >= 1) return "full";
  return share >= 0.7 ? "close" : "";
}

function Bar(
  props: Readonly<{ label: string; used: string; of: string; share: number }>,
) {
  return (
    <div className="budget-bar">
      <p>
        <span>{props.label}</span>
        <span>
          {props.used} of {props.of}
        </span>
      </p>
      <span className="budget-track-bar" aria-hidden="true">
        <span
          className={`budget-fill-bar ${level(props.share)}`}
          style={{ width: `${(Math.min(1, props.share) * 100).toString()}%` }}
        />
      </span>
    </div>
  );
}

export function BudgetMeter(props: Readonly<{ run: Run; limits: Limits }>) {
  const { run, limits } = props;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  // Closes on a press outside, like any popover.
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
    };
  }, [open]);
  const lookups = run.steps.filter((s) => s.tool !== "record_decision");
  const chf = run.steps.reduce((sum, s) => sum + (s.cost_chf ?? 0), 0);
  const byLookups = limits.lookups ? lookups.length / limits.lookups : 0;
  const byChf = limits.chf ? chf / limits.chf : 0;
  const share = Math.max(byLookups, byChf);
  const count = lookups.length.toString();
  if (!limits.lookups) return <>{count}</>;
  return (
    <div ref={root} className={`budget ${level(share)}`}>
      <button
        type="button"
        className="budget-trigger"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`${count} ${lookups.length === 1 ? "lookup" : "lookups"}, ${Math.round(share * 100).toString()}% of the budget. Show the breakdown`}
        onClick={() => {
          setOpen(!open);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
        }}
      >
        <Ring share={share} />
        {count} of {limits.lookups}
      </button>
      <div id={panelId} className="budget-panel" hidden={!open}>
        <Bar
          label="Lookups"
          used={count}
          of={limits.lookups.toString()}
          share={byLookups}
        />
        {limits.chf !== undefined && (
          <Bar
            label="Model cost"
            used={`CHF ${chf.toFixed(4)}`}
            of={`CHF ${limits.chf.toFixed(2)}`}
            share={byChf}
          />
        )}
        {lookups.length > 0 && (
          <ul className="budget-list">
            {lookups.map((step) => (
              <li key={step.id}>
                <span>{lookupLabel(step)}</span>
                <span>
                  {step.cost_chf ? `CHF ${step.cost_chf.toFixed(4)}` : "free"}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="budget-note">
          At either limit the agent stops and hands over what it found.
        </p>
      </div>
    </div>
  );
}

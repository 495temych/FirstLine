import { useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/base/buttons/button";
import type { TabId, ViewId } from "./nav";

/** The five-minute story, one chapter a view. `docs/DEMO.md` says why. */
const chapters: {
  view: ViewId;
  tab?: TabId;
  title: string;
  look: string;
}[] = [
  {
    view: "assistant",
    title: "Ask as an employee",
    look: "Pick an example or write your own problem. It looks things up and asks before any fix runs. Some close right here. When it can't fix one, confirm the ticket and follow it to the Queue.",
  },
  {
    view: "queue",
    title: "A technician decides",
    look: "Your ticket waits here with what the Assistant found. Approve, reroute or reject it. Load a batch from the desk to watch the agent work a morning's tickets live.",
  },
  {
    view: "roi",
    title: "Is it worth it?",
    look: "Set your desk's numbers and read it slide by slide: francs back for every franc it costs, the time employees and the desk get back, and which kinds of problem to remove rather than automate.",
  },
  {
    view: "evaluation",
    title: "How sure we are",
    look: "Every number comes from a saved run on labelled tickets, with its likely range, and each decision is valued in francs. Models, next in the menu, compares accuracy, price and where each model runs.",
  },
  {
    view: "safety",
    title: "What stops it",
    look: "Which rules code enforces and which are only instructions, the tickets written to break them, and whether it does as well for every office.",
  },
];

const KEY = "firstline-tour";

/** The chapter a reader stopped at, if the browser lets us remember it. */
function saved(): number | null {
  try {
    const value = window.localStorage.getItem(KEY);
    const step = value === null ? Number.NaN : Number(value);
    return step >= 0 && step < chapters.length ? step : null;
  } catch {
    return null;
  }
}

function remember(step: number | null) {
  try {
    if (step === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, step.toString());
  } catch {
    // a private window keeps no progress, and the tour still works
  }
}

/** A guided tour of the five chapters: start, skip, resume or start again. A link
 * with `?tour=1` opens it at the start, on the Assistant, where the app opens. */
export function Tour({
  go,
}: Readonly<{ go: (view: ViewId, tab?: TabId) => void }>) {
  const [step, setStep] = useState<number | null>(() =>
    new URLSearchParams(window.location.search).has("tour") ? 0 : null,
  );
  const [stopped, setStopped] = useState<number | null>(saved);

  const show = (next: number) => {
    const chapter = chapters[next];
    setStep(next);
    remember(next);
    go(chapter.view, chapter.tab);
  };

  const skip = () => {
    setStopped(step);
    setStep(null);
  };

  const finish = () => {
    remember(null);
    setStopped(null);
    setStep(null);
  };

  if (step === null) {
    return (
      <Button
        variant="secondary"
        className="tour-start"
        onClick={() => {
          show(stopped ?? 0);
        }}
      >
        {stopped === null
          ? "Take the 5-minute tour"
          : `Resume the tour, ${(stopped + 1).toString()} of ${chapters.length.toString()}`}
      </Button>
    );
  }

  const chapter = chapters[step];
  const last = step === chapters.length - 1;
  // The top bar blurs what is behind it, which would pin a fixed panel inside it.
  return createPortal(
    <aside className="tour" aria-labelledby="tour-title">
      <p className="tour-count">
        Chapter {step + 1} of {chapters.length}
      </p>
      <h2 id="tour-title">{chapter.title}</h2>
      <p>{chapter.look}</p>
      <div className="tour-actions">
        <button type="button" className="link" onClick={skip}>
          Skip the tour
        </button>
        {step > 0 && (
          <Button
            variant="secondary"
            size="small"
            onClick={() => {
              show(step - 1);
            }}
          >
            Back
          </Button>
        )}
        <Button
          size="small"
          onClick={() => {
            if (last) finish();
            else show(step + 1);
          }}
        >
          {last ? "Finish" : "Next"}
        </Button>
      </div>
      {step > 0 && (
        <button
          type="button"
          className="link tour-again"
          onClick={() => {
            show(0);
          }}
        >
          Start again
        </button>
      )}
    </aside>,
    document.body,
  );
}

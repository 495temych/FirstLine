/* What a decision rests on, after Kokonut UI's "AI Inline Citations" (MIT,
   kokonutui.com): a chip per source, and one preview that shows the chosen
   chip's passage and lights the step it points at. FirstLine's agent cites
   the steps its decision rests on, not single sentences, so the chips sit
   under the decision rather than inside the text. */
import { useId, useState } from "react";
import {
  RiBookOpenLine,
  RiHistoryLine,
  RiTerminalBoxLine,
  RiToolsLine,
  RiUserSearchLine,
} from "@remixicon/react";
import type { Run } from "./api";
import { sourcesOf, type Source } from "./evidence";

const ICON: Record<string, typeof RiToolsLine> = {
  guide: RiBookOpenLine,
  lookup_requester: RiUserSearchLine,
  find_similar_incidents: RiHistoryLine,
  run_check: RiTerminalBoxLine,
};

export function Sources(
  props: Readonly<{ run: Run; onLight: (step?: string) => void }>,
) {
  const sources = sourcesOf(props.run);
  const [active, setActive] = useState<string>();
  const previewId = useId();
  if (sources.length === 0) return null;
  const shown = sources.find((s) => s.id === active);
  const choose = (source?: Source) => {
    setActive(source?.id);
    props.onLight(source?.step);
  };
  return (
    <div className="sources">
      <p className="sources-head">Rests on</p>
      <ul className="source-chips" aria-label="What the decision rests on">
        {sources.map((source) => {
          const Icon = ICON[source.kind] ?? RiToolsLine;
          const on = source.id === active;
          return (
            <li key={source.id}>
              <button
                type="button"
                className={[
                  "source-chip",
                  on ? "on" : "",
                  source.dropped ? "dropped" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
                aria-pressed={on}
                aria-controls={previewId}
                onClick={() => {
                  choose(on ? undefined : source);
                }}
                onMouseEnter={() => {
                  choose(source);
                }}
                onFocus={() => {
                  choose(source);
                }}
              >
                <Icon className="source-icon" aria-hidden="true" />
                {source.label}
                {source.dropped && <span className="sr-only">, dropped</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p id={previewId} className="source-preview" aria-live="polite">
        {shown
          ? shown.passage
          : "Choose a source to see the passage behind the decision."}
      </p>
    </div>
  );
}

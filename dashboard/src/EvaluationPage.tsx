import { useState, type ReactNode } from "react";
import { Evaluations } from "./Evaluations";
import { Models } from "./Models";
import { Pills } from "./Pills";
import {
  withWorkload,
  workloadFrom,
  workloadLabels,
  workloads,
  type Workload,
} from "./workload";

/** One workload at a time, Queue or Assistant, chosen above the page and kept
 * in the link, so a page never mixes the two. */
function ByWorkload({
  children,
}: Readonly<{ children: (workload: Workload) => ReactNode }>) {
  const [workload, setWorkload] = useState<Workload>(() =>
    workloadFrom(window.location.search),
  );
  const choose = (next: Workload) => {
    setWorkload(next);
    window.history.replaceState(
      null,
      "",
      withWorkload(window.location.search, next),
    );
  };
  return (
    <>
      <div className="filters workload-switch">
        <Pills
          legend="Workload"
          options={workloads}
          value={workload}
          label={(w) => workloadLabels[w]}
          onChange={choose}
        />
      </div>
      {children(workload)}
    </>
  );
}

/** Evaluation: how often each workload decides right, and what that is worth. */
export function EvaluationPage() {
  return <ByWorkload>{(w) => <Evaluations workload={w} />}</ByWorkload>;
}

/** Models: which model each workload should run on. */
export function ModelsPage() {
  return <ByWorkload>{(w) => <Models workload={w} />}</ByWorkload>;
}

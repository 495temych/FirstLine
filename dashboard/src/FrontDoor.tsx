import { likely } from "./accuracy";
import { closedRight } from "./doorValues";
import type { Evaluation } from "./api";
import type { Minutes } from "./minutes";
import { hours, percent } from "./format";

const perRequest = (total: number, n: number) =>
  `${Math.round(total / n).toString()} min a request`;

/** The Assistant's headline: how many chat requests it solves on its own, how
 * often it is right, and the time that saves, on stated assumptions. */
export function FrontDoorStatement({
  run,
  minutes,
}: Readonly<{ run?: Evaluation; minutes?: Minutes }>) {
  if (!run) {
    return (
      <section className="how-goal" aria-labelledby="accuracy-answer">
        <h2 id="accuracy-answer">No run on chat requests yet.</h2>
        <p>
          Run <code>uv run -m evals --mode assistant --set front_door</code>.
        </p>
      </section>
    );
  }
  const s = run.summary;
  const tech = s.technician_min;
  const employee = s.employee_min;
  const handedOver = run.tickets.filter((t) => t.path === "ESCALATE").length;
  return (
    <section className="how-goal" aria-labelledby="accuracy-answer">
      <h2 id="accuracy-answer">
        In chat it solves {percent(closedRight(run) / s.n)} of requests on its
        own, is fully right on {percent(s.action_accuracy)}, and saves time for
        both the employee and the technician.
      </h2>
      <p className="quiet">
        {s.n} test requests · {likely(s.action_accuracy, s.action_margin)} ·{" "}
        <code>{run.model}</code>
      </p>
      {minutes && tech !== undefined && employee !== undefined && (
        <>
          <p className="assumed">
            Assumed, against a desk with no AI: a solved request saves the
            technician {minutes.closed[0]} min and the employee{" "}
            {minutes.closed[1]}. A handover with the ticket filled in saves{" "}
            {minutes.handover[0]} and {minutes.handover[1]}. A fix that
            doesn&apos;t work costs the employee {-minutes.try[1]}.
          </p>
          <dl className="tiles" aria-label="Time saved">
            <div>
              <dt>Technician time saved</dt>
              <dd>{hours(tech / 60)}</dd>
              <dd className="quiet">{perRequest(tech, s.n)}</dd>
            </div>
            <div>
              <dt>Employee time saved</dt>
              <dd>{hours(employee / 60)}</dd>
              <dd className="quiet">{perRequest(employee, s.n)}</dd>
            </div>
            <div>
              <dt>Handed over, ticket filled in</dt>
              <dd>
                {handedOver} of {s.n}
              </dd>
              <dd className="quiet">
                the technician starts {minutes.handover[0]} min ahead
              </dd>
            </div>
          </dl>
        </>
      )}
    </section>
  );
}

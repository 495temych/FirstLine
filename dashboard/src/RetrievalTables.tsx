import type { RetrievalView } from "./api";
import { francs, percent, rate } from "./format";

/** Whether search changes the decision, on the development set. */
export function Decision({ view }: Readonly<{ view: RetrievalView }>) {
  const { with_search: on, without_search: off } = view.decision;
  const cost = on
    ? `, about ${francs(on.cost_per_ticket_chf * on.n)} on the development set`
    : "";
  const line = (r: NonNullable<typeof on>) =>
    `${percent(r.path_accuracy)}, give or take ${percent(r.path_margin)}, on ${r.n.toString()} tickets`;
  return (
    <section className="how-section" aria-labelledby="decision">
      <h2 id="decision">Does search change the decision?</h2>
      <dl className="answers">
        <dt>Right path with search</dt>
        <dd>{on ? line(on) : "No development run is saved yet."}</dd>
        <dt>Right path without it</dt>
        <dd>
          {off
            ? line(off)
            : `Not measured yet. With search off the agent answers in plain text, with no path to score. Measuring it needs a run where the decision gets no playbook${cost}.`}
        </dd>
      </dl>
      {on && (
        <p className="caption">
          From run <code>{on.run}</code>.
        </p>
      )}
    </section>
  );
}

/** Hit rate and false matches for each family. */
export function Families({ view }: Readonly<{ view: RetrievalView }>) {
  const families = [view.sets.dev, view.sets.unseen_dev].flatMap((set) =>
    Object.entries(set?.by_family ?? {}),
  );
  return (
    <section className="how-section" aria-labelledby="families">
      <h2 id="families">By family</h2>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {[
                "Family",
                "Playbook",
                "Tickets",
                "Hit rate",
                "False matches",
              ].map((name) => (
                <th key={name} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {families.map(([code, family]) => (
              <tr key={code}>
                <td>{family.name}</td>
                <td>
                  <code>{family.doc ?? "None"}</code>
                </td>
                <td>{family.n}</td>
                <td>{rate(family.hit_rate)}</td>
                <td>{rate(family.false_match_rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

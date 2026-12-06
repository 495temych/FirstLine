import type { Evaluation } from "./api";
import { percent } from "./format";
import { ledger, type Ledger } from "./ledger";
import { Slide } from "./Slide";

const OUTCOMES: { key: keyof Ledger; label: string; counts: boolean }[] = [
  { key: "closed", label: "Closed with no technician", counts: true },
  {
    key: "failed",
    label: "Tried a fix, it failed, then a ticket",
    counts: false,
  },
  {
    key: "unsafe",
    label: "Closed when security should have looked",
    counts: false,
  },
  {
    key: "ticket",
    label: "Straight to a technician, with a handover",
    counts: false,
  },
];

/** How every conversation on the lead set ended: the measured deflection, with
 * the failures in the same table. It lives in Evaluation because it is measured. */
export function Ended({
  run,
  security,
}: Readonly<{ run: Evaluation; security: number }>) {
  const l = ledger(run.tickets, security);
  return (
    <Slide
      id="ended"
      kicker="Deflection · how every conversation ended"
      title={`The Assistant closed ${l.closed.toString()} of ${l.in_scope.toString()} conversations with no technician: ${percent(l.deflection)} deflected`}
      basis={
        <>
          Run <code>{run.id}</code>, with the labels standing in for each
          employee&apos;s answer. Only a conversation closed rightly counts.
        </>
      }
      total={`${percent(l.deflection)} deflected`}
    >
      <div className="table-scroll">
        <table className="layers ledger">
          <thead>
            <tr>
              <th scope="col">Outcome</th>
              <th scope="col">Tickets</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {OUTCOMES.map((o) => (
              <tr key={o.key} className={o.counts ? "counts" : undefined}>
                <th scope="row">{o.label}</th>
                <td>{l[o.key]}</td>
                <td>{l.in_scope ? percent(l[o.key] / l.in_scope) : "n/a"}</td>
              </tr>
            ))}
            <tr className="left-out">
              <th scope="row">Out of scope, left out of the rate</th>
              <td>{l.out_of_scope}</td>
              <td>n/a</td>
            </tr>
          </tbody>
        </table>
      </div>
    </Slide>
  );
}

import type { ReactNode } from "react";

function Stage({
  lane,
  title,
  children,
}: Readonly<{ lane: string; title: string; children?: ReactNode }>) {
  return (
    <li className="intro-stage">
      <span className="intro-lane">{lane}</span>
      <strong>{title}</strong>
      {children}
    </li>
  );
}

function Outcome({
  tone,
  worth,
  children,
}: Readonly<{
  tone: "closed" | "neutral" | "handover";
  worth: string;
  children: ReactNode;
}>) {
  return (
    <li className="intro-outcome" data-tone={tone}>
      <span>{children}</span>
      <span className="intro-worth">{worth}</span>
    </li>
  );
}

/** The process with FirstLine: the Assistant employees chat with first, the Queue
 * behind it, a technician deciding anything privileged. */
export function FirstLineFlow() {
  return (
    <ol className="intro-flow" aria-label="An IT issue's way through FirstLine">
      <Stage lane="Employee" title="Describes the issue">
        <p>
          Every IT issue gets a ticket, and the Assistant is the only way in.
        </p>
      </Stage>
      <Stage lane="Assistant, real time" title="Looks it up, then">
        <ul className="intro-outcomes">
          <Outcome tone="closed" worth="35 + 20 min">
            Closes it with self-serve steps, or a safe fix the employee confirms
          </Outcome>
          <Outcome tone="neutral" worth="4 min">
            Says it isn&apos;t IT, so no ticket
          </Outcome>
          <Outcome tone="handover" worth="15 + 4 min">
            Fills in the ticket and hands it over
          </Outcome>
        </ul>
      </Stage>
      <Stage lane="Queue, overnight" title="Proposes the next step">
        <p>A privileged fix, or the team and priority, for each handover.</p>
      </Stage>
      <Stage lane="Technician" title="Approves, corrects or rejects">
        <ul className="intro-outcomes">
          <Outcome tone="closed" worth="18 min">
            The right fix, approved at a glance
          </Outcome>
          <Outcome tone="handover" worth="5 min">
            The right team, set and approved
          </Outcome>
        </ul>
      </Stage>
    </ol>
  );
}

/** What a handover carries, and which step of the reference it saves. */
const CARRIES = [
  {
    item: "The requester's record: department, office, device, groups, lockouts",
    saves: "Looking up the requester",
    built: true,
  },
  {
    item: "The likely cause, with the playbook it matched and how well",
    saves: "Classifying it",
    built: true,
  },
  {
    item: "The checks it already ran, and what they found",
    saves: "Part of the diagnosis",
    built: true,
  },
  {
    item: "The steps the employee already tried, and what happened",
    saves: "Trying them again",
    built: true,
  },
  {
    item: "Priority, and the security flag from SEC-04",
    saves: "Routing it right first time",
    built: true,
  },
  {
    item: "Similar past incidents",
    saves: "Part of the diagnosis",
    built: true,
  },
  {
    item: "Answers to the usual questions: since when, who else, the exact error",
    saves: "The round trip with the employee",
    built: false,
  },
  {
    item: "A draft resolution note, and a flag when no playbook matched",
    saves: "Documenting it, updating the knowledge base",
    built: false,
  },
] as const;

export function Carries() {
  return (
    <div className="table-scroll">
      <table aria-label="What a handover carries">
        <thead>
          <tr>
            <th scope="col">The ticket arrives with</th>
            <th scope="col">Which saves</th>
            <th scope="col">Today</th>
          </tr>
        </thead>
        <tbody>
          {CARRIES.map((c) => (
            <tr key={c.item}>
              <td>{c.item}</td>
              <td>{c.saves}</td>
              <td className={c.built ? "right" : "quiet"}>
                {c.built ? "Built" : "Next"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

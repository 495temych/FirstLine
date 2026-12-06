import type { CSSProperties } from "react";
import { acceptedGrid, expectedPath, netValue, worth } from "./accuracy";
import type { Evaluation, ScoredTicket } from "./api";
import type { Matrix } from "./barReport";
import { ceiling } from "./doorValues";
import { pathLabels, signedChf } from "./format";

/** A cell of the matrix: the agent chose `chosen` on tickets whose label's
 * first path is `expected`. */
export interface Cell {
  expected: string;
  chosen: string;
}

const sameCell = (a: Cell | null, b: Cell) =>
  a?.expected === b.expected && a.chosen === b.chosen;

/** The tickets in each cell, by expected path and chosen path. */
function cellsOf(run: Evaluation) {
  const cells = new Map<string, ScoredTicket[]>();
  for (const t of run.tickets) {
    const at = `${expectedPath(t)}|${t.path}`;
    cells.set(at, [...(cells.get(at) ?? []), t]);
  }
  return (expected: string, chosen: string) =>
    cells.get(`${expected}|${chosen}`) ?? [];
}

/** "12 × +5, 3 × −3", when the tickets in a cell aren't all worth the same,
 * such as handovers to the right team and to the wrong one. */
function split(tickets: ScoredTicket[]) {
  const by = new Map<number, number>();
  for (const t of tickets) by.set(worth(t), (by.get(worth(t)) ?? 0) + 1);
  if (by.size < 2) return null;
  return [...by]
    .sort((a, b) => b[0] - a[0])
    .map(([value, n]) => `${n.toString()} × ${signedChf(value)}`)
    .join(", ");
}

function DecisionCell({
  cell,
  tickets,
  accepted,
  top,
  selected,
  onSelect,
}: Readonly<{
  cell: Cell;
  tickets: ScoredTicket[];
  accepted: number;
  top: number;
  selected: boolean;
  onSelect: (cell: Cell) => void;
}>) {
  const { expected, chosen } = cell;
  const count = tickets.length;
  const amount = tickets.reduce((a, t) => a + worth(t), 0);
  const share = Math.abs(amount) / top;
  const mix = split(tickets);
  const also = accepted > 0 ? `, ${accepted.toString()} accepted too` : "";
  const label = `Right answer ${pathLabels[expected]}, chose ${pathLabels[chosen]}: ${count.toString()} ${count === 1 ? "ticket" : "tickets"}, CHF ${signedChf(amount)}${also}`;
  let sign = "zero";
  if (amount > 0) sign = "gain";
  else if (amount < 0) sign = "loss";
  return (
    <td
      className={`cell ${sign}`}
      data-accepted={accepted > 0 && expected !== chosen}
      data-right={expected === chosen}
      data-selected={selected}
      style={
        { "--share": `${Math.round(share * 85).toString()}%` } as CSSProperties
      }
      data-strong={share >= 0.5}
      title={label}
    >
      {count === 0 ? (
        <span aria-label={label}>–</span>
      ) : (
        <button
          type="button"
          aria-label={label}
          aria-pressed={selected}
          onClick={() => {
            onSelect(cell);
          }}
        >
          <span className="count">{count}</span>
          <small>{signedChf(amount)}</small>
          {mix && <small className="mix">{mix}</small>}
          {accepted > 0 && accepted < count && (
            <small>{accepted} accepted</small>
          )}
        </button>
      )}
    </td>
  );
}

/** One grid for both questions: how many tickets of each expected path got
 * each chosen path, and what they were worth in CHF. Each row ends with what it
 * earned of the most it could. */
export function DecisionMatrix({
  run,
  selected,
  onSelect,
}: Readonly<{
  run: Evaluation;
  selected: Cell | null;
  onSelect: (cell: Cell) => void;
}>) {
  const paths = Object.keys(run.confusion);
  const at = cellsOf(run);
  const accepted = acceptedGrid(run);
  const amount = (e: string, c: string) =>
    at(e, c).reduce((a, t) => a + worth(t), 0);
  const top = Math.max(
    ...paths.flatMap((e) => paths.map((c) => Math.abs(amount(e, c)))),
    1,
  );
  const rowTickets = (e: string) =>
    run.tickets.filter((t) => expectedPath(t) === e);
  const hasCeiling = run.tickets.every((t) => t.best_chf !== undefined);
  const most = hasCeiling ? ceiling(run) : null;
  const total = netValue(run);
  return (
    <figure className="matrix-figure">
      <figcaption>Decisions: tickets, and their value in CHF</figcaption>
      <div className="table-scroll">
        <table
          className="matrix decisions"
          aria-label="Decision matrix, in tickets and CHF"
        >
          <thead>
            <tr>
              <th rowSpan={2}>Right answer</th>
              <th colSpan={paths.length} className="axis">
                Agent chose
              </th>
              <th rowSpan={2}>{hasCeiling ? "Earned / possible" : "Earned"}</th>
            </tr>
            <tr>
              {paths.map((path) => (
                <th key={path}>{pathLabels[path]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {paths.map((expected) => {
              const row = rowTickets(expected);
              const earned = row.reduce((a, t) => a + worth(t), 0);
              const best = row.reduce((a, t) => a + (t.best_chf ?? 0), 0);
              return (
                <tr key={expected}>
                  <th scope="row">
                    {pathLabels[expected]}
                    <small>{row.length} tickets</small>
                  </th>
                  {paths.map((chosen) => {
                    const cell = { expected, chosen };
                    return (
                      <DecisionCell
                        key={chosen}
                        cell={cell}
                        tickets={at(expected, chosen)}
                        accepted={accepted[expected]?.[chosen] ?? 0}
                        top={top}
                        selected={sameCell(selected, cell)}
                        onSelect={onSelect}
                      />
                    );
                  })}
                  <td className="earned">
                    <strong>{signedChf(earned)}</strong>
                    {hasCeiling && <small>/ {signedChf(best)}</small>}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">Tickets</th>
              {paths.map((path) => (
                <td key={path}>
                  {run.tickets.filter((t) => t.path === path).length}
                </td>
              ))}
              <td className="earned">
                <strong>CHF {signedChf(total)}</strong>
                {most !== null && <small>/ {signedChf(most)}</small>}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </figure>
  );
}

/** What each decision is worth to the desk, and why: one workload's utility
 * matrix, as `evals/utility.py` sets it. */
export function UtilityKey({ matrix }: Readonly<{ matrix: Matrix }>) {
  return (
    <dl className="price-key">
      {matrix.key.map((c) => (
        <div key={c.what} data-sign={Math.sign(c.worth)}>
          <dt>
            <span className="key-decision">{c.decision}</span>
            CHF {signedChf(c.worth)} <span>{c.what}</span>
          </dt>
          <dd>{c.why}</dd>
        </div>
      ))}
    </dl>
  );
}

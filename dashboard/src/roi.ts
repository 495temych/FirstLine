/** The ROI Calculator: what `/api/roi` serves, and the sums at the reader's
 * inputs, done here so every slider moves every figure at once. One desk: every
 * ticket starts in the Assistant, which closes a share; the rest reach the Queue
 * with a handover, where a share of proposals is approved unchanged. */

export type Quadrant = "eliminate" | "automate" | "simplify" | "increase";

/** Minutes saved against a desk with no AI: [technician, employee]. */
export type Minutes = [number, number];

export interface Inputs {
  staff: number;
  /** Tickets each person raises a month. */
  tickets_per_person: number;
  tech_chf_per_hour: number;
  employee_chf_per_hour: number;
  /** Tickets the Assistant closes with no technician. */
  closed_share: number;
  /** Queue proposals a technician approves unchanged. */
  approved_share: number;
}

export interface Fixed {
  minutes: {
    closed: Minutes;
    handover: Minutes;
    failed_try: Minutes;
    approved: Minutes;
  };
  /** Tries that don't work, for every ticket the Assistant closes. */
  failed_per_close: number;
  review_minutes: number;
  platform_chf_month: number;
  teaching_hours_month: number;
  upkeep_hours_week: number;
  integration_chf: number;
  integration_years: number;
}

export interface Family {
  code: string;
  name: string;
  /** Its share of all tickets. */
  share: number;
  quadrant: Quadrant;
  why: string;
}

export interface RoiInputs {
  defaults: Inputs;
  fixed: Fixed;
  sources: Record<string, string>;
  families: Family[];
}

/** One part of a bar: what it is, its francs a year, and the sum behind it. */
export interface Part {
  label: string;
  chf: number;
  sum: string;
}

export interface Roi {
  tickets: number;
  closed: number;
  handed: number;
  employee: Part[];
  desk: Part[];
  cost: Part[];
  value: number;
  costs: number;
  net: number;
  /** Francs back for every franc FirstLine costs. */
  ratio: number;
  desk_hours_month: number;
  employee_hours_month: number;
}

const total = (parts: Part[]) => parts.reduce((sum, p) => sum + p.chf, 0);

const n = (value: number) => Math.round(value).toLocaleString("de-CH");

/** A sum written out: "2,268 × 35 min × CHF 60 an hour". */
const sum = (count: number, mins: number, rate: number) =>
  `${n(count)} × ${n(mins)} min × CHF ${n(rate)} an hour`;

/** The year at the reader's desk, both sides and what it costs. */
export function compute(inputs: Inputs, fixed: Fixed): Roi {
  const tech = inputs.tech_chf_per_hour / 60;
  const employee = inputs.employee_chf_per_hour / 60;
  const tickets = inputs.staff * inputs.tickets_per_person * 12;
  const closed = tickets * inputs.closed_share;
  const handed = tickets - closed;
  const failed = closed * fixed.failed_per_close;
  const approved = handed * inputs.approved_share;
  const m = fixed.minutes;
  const employeeParts: Part[] = [
    {
      label: "Waiting removed, closed in the Assistant",
      chf: closed * m.closed[1] * employee,
      sum: sum(closed, m.closed[1], inputs.employee_chf_per_hour),
    },
    {
      label: "A round trip saved, handed over filled in",
      chf: handed * m.handover[1] * employee,
      sum: sum(handed, m.handover[1], inputs.employee_chf_per_hour),
    },
    {
      label: "Lost on tries that didn't work",
      chf: failed * m.failed_try[1] * employee,
      sum: `−${sum(failed, -m.failed_try[1], inputs.employee_chf_per_hour)}`,
    },
  ];
  const deskParts: Part[] = [
    {
      label: "First pass removed, closed in the Assistant",
      chf: closed * m.closed[0] * tech,
      sum: sum(closed, m.closed[0], inputs.tech_chf_per_hour),
    },
    {
      label: "Checks already run, handed over",
      chf: handed * m.handover[0] * tech,
      sum: sum(handed, m.handover[0], inputs.tech_chf_per_hour),
    },
    {
      label: "Right team set, approved unchanged",
      chf: approved * m.approved[0] * tech,
      sum: sum(approved, m.approved[0], inputs.tech_chf_per_hour),
    },
  ];
  const teaching = fixed.teaching_hours_month * 12;
  const upkeep = fixed.upkeep_hours_week * 52;
  const costParts: Part[] = [
    {
      label: "Models and hosting",
      chf: fixed.platform_chf_month * 12,
      sum: `12 × CHF ${n(fixed.platform_chf_month)}`,
    },
    {
      label: "Reviewing proposals",
      chf: handed * fixed.review_minutes * tech,
      sum: sum(handed, fixed.review_minutes, inputs.tech_chf_per_hour),
    },
    {
      label: "Teaching it and keeping it running",
      chf: (teaching + upkeep) * inputs.tech_chf_per_hour,
      sum: `${n(teaching + upkeep)} h × CHF ${n(inputs.tech_chf_per_hour)}`,
    },
    {
      label: "Integration, spread over the years",
      chf: fixed.integration_chf / fixed.integration_years,
      sum: `CHF ${n(fixed.integration_chf)} ÷ ${n(fixed.integration_years)} years`,
    },
  ];
  const value = total(employeeParts) + total(deskParts);
  const costs = total(costParts);
  const deskMinutes =
    closed * m.closed[0] +
    handed * m.handover[0] +
    approved * m.approved[0] -
    handed * fixed.review_minutes;
  const employeeMinutes =
    closed * m.closed[1] + handed * m.handover[1] + failed * m.failed_try[1];
  return {
    tickets,
    closed,
    handed,
    employee: employeeParts,
    desk: deskParts,
    cost: costParts,
    value,
    costs,
    net: value - costs,
    ratio: costs > 0 ? value / costs : 0,
    desk_hours_month: deskMinutes / 60 / 12,
    employee_hours_month: employeeMinutes / 60 / 12,
  };
}

/** What one kind of problem costs a year today, on each side, with no AI. */
export function today(family: Family, inputs: Inputs, fixed: Fixed) {
  const tickets = inputs.staff * inputs.tickets_per_person * 12 * family.share;
  const [tech, employee] = fixed.minutes.closed;
  return {
    tickets,
    desk: (tickets * tech * inputs.tech_chf_per_hour) / 60,
    employee: (tickets * employee * inputs.employee_chf_per_hour) / 60,
  };
}

export const partsTotal = total;

/** One month on the break-even chart: what FirstLine has given back and cost
 * so far, in francs. */
export interface Month {
  month: number;
  value: number;
  cost: number;
}

export interface BreakEven {
  months: Month[];
  /** The month value overtakes cost, to one decimal, or null within the horizon. */
  month: number | null;
  /** The integration, paid before the first month. */
  upfront: number;
  /** Value less running costs, each month. */
  monthlyNet: number;
}

/** When FirstLine pays for itself. The integration is paid up front, not spread
 * over the years as in the yearly figures; after that, each month adds a twelfth
 * of the value and of the running costs. `deskOnly` counts only the desk's hours,
 * the money Petra's budget sees, and leaves the employees' time out. */
export function breakEven(r: Roi, fixed: Fixed, deskOnly = false): BreakEven {
  const horizon = fixed.integration_years * 12;
  const upfront = fixed.integration_chf;
  const running = (r.costs - upfront / fixed.integration_years) / 12;
  const value = (deskOnly ? total(r.desk) : r.value) / 12;
  const monthlyNet = value - running;
  const months = Array.from({ length: horizon + 1 }, (_, month) => ({
    month,
    value: value * month,
    cost: upfront + running * month,
  }));
  const at = monthlyNet > 0 ? upfront / monthlyNet : Infinity;
  return {
    months,
    month: at <= horizon ? Math.round(at * 10) / 10 : null,
    upfront,
    monthlyNet,
  };
}

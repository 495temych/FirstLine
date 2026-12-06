import { useState } from "react";
import { api } from "./api";
import { BreakEvenChart } from "./BreakEven";
import { hours, percent, yearly } from "./format";
import {
  breakEven,
  compute,
  partsTotal,
  today,
  type Family,
  type Fixed,
  type Inputs,
  type Part,
  type Quadrant,
  type Roi,
  type RoiInputs,
} from "./roi";
import { Loading } from "./motion/Loading";
import { Num } from "./motion/Num";
import { Pills } from "./Pills";
import { Figure, Figures, Slide } from "./Slide";
import { Slider } from "./Slider";
import { useLoad } from "./useLoad";

/** A month of a technician's working hours, to put released hours in people. */
const HOURS_A_PERSON = 160;

/** One side's year as a bar split into its parts, each with its sum under it. */
function Bar({
  parts,
  tone,
  label,
}: Readonly<{
  parts: Part[];
  tone: "employee" | "desk" | "cost";
  label: string;
}>) {
  const shown = parts.filter((p) => p.chf > 0);
  const whole = partsTotal(shown);
  return (
    <div className={`split split-${tone}`}>
      <div className="split-track" role="img" aria-label={label}>
        {shown.map((p, i) => (
          <span
            key={p.label}
            className={`split-part split-step-${Math.min(i, 3).toString()}`}
            style={{ flexGrow: whole > 0 ? p.chf / whole : 0 }}
          />
        ))}
      </div>
      <ul className="split-parts">
        {parts.map((p) => (
          <li key={p.label}>
            <strong>
              <Num value={yearly(p.chf)} />
            </strong>
            <span>{p.label}</span>
            <code>{p.sum}</code>
          </li>
        ))}
      </ul>
    </div>
  );
}

const QUADRANTS: { id: Quadrant; title: string; what: string }[] = [
  {
    id: "simplify",
    title: "Simplify",
    what: "Helps the desk: make it easy for the employee",
  },
  {
    id: "increase",
    title: "Increase",
    what: "Helps both: we want more of this",
  },
  {
    id: "eliminate",
    title: "Eliminate",
    what: "Helps nobody: remove the cause",
  },
  {
    id: "automate",
    title: "Automate",
    what: "Helps the employee: let the Assistant close it",
  },
];

function Matrix({
  families,
  inputs,
  fixed,
}: Readonly<{ families: Family[]; inputs: Inputs; fixed: Fixed }>) {
  return (
    <div className="matrix-grid">
      {QUADRANTS.map((q) => (
        <div key={q.id} className={`matrix-cell matrix-${q.id}`}>
          <p className="matrix-head">
            <span className={`matrix-tag tag-${q.id}`}>{q.title}</span>
            <span className="quiet">{q.what}</span>
          </p>
          <ul>
            {families
              .filter((f) => f.quadrant === q.id)
              .map((f) => {
                const t = today(f, inputs, fixed);
                return (
                  <li key={f.code}>
                    <span>{f.name}</span>
                    <span className="quiet">{yearly(t.desk + t.employee)}</span>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Eliminate({
  families,
  inputs,
  fixed,
}: Readonly<{ families: Family[]; inputs: Inputs; fixed: Fixed }>) {
  return (
    <div className="table-scroll">
      <table className="layers irritants">
        <thead>
          <tr>
            <th scope="col">Kind of problem</th>
            <th scope="col">Tickets a year</th>
            <th scope="col">The desk loses</th>
            <th scope="col">Employees lose</th>
            <th scope="col">Why it happens</th>
          </tr>
        </thead>
        <tbody>
          {families.map((f) => {
            const t = today(f, inputs, fixed);
            return (
              <tr key={f.code}>
                <th scope="row">{f.name}</th>
                <td>{Math.round(t.tickets).toLocaleString("de-CH")}</td>
                <td>{yearly(t.desk)}</td>
                <td>{yearly(t.employee)}</td>
                <td>{f.why}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Desk({
  inputs,
  defaults,
  set,
}: Readonly<{
  inputs: Inputs;
  defaults: Inputs;
  set: (change: Partial<Inputs>) => void;
}>) {
  return (
    <aside className="roi-inputs" aria-label="Your desk">
      <h2>Your desk</h2>
      <Slider
        id="staff"
        label="Staff"
        value={inputs.staff}
        shown={inputs.staff.toLocaleString("de-CH")}
        range={[10, 5000, 10]}
        onChange={(v) => {
          set({ staff: v });
        }}
      />
      <Slider
        id="tickets-per-person"
        label="Tickets a person a month"
        value={inputs.tickets_per_person}
        shown={inputs.tickets_per_person.toFixed(1)}
        range={[0.1, 3, 0.1]}
        hint="Service desks commonly see 1 to 2."
        onChange={(v) => {
          set({ tickets_per_person: v });
        }}
      />
      <Slider
        id="tech-rate"
        label="A technician's hour"
        value={inputs.tech_chf_per_hour}
        shown={`CHF ${inputs.tech_chf_per_hour.toString()}`}
        range={[40, 150, 5]}
        onChange={(v) => {
          set({ tech_chf_per_hour: v });
        }}
      />
      <Slider
        id="employee-rate"
        label="An employee's hour"
        value={inputs.employee_chf_per_hour}
        shown={`CHF ${inputs.employee_chf_per_hour.toString()}`}
        range={[40, 200, 5]}
        onChange={(v) => {
          set({ employee_chf_per_hour: v });
        }}
      />
      <Slider
        id="closed-share"
        label="The Assistant closes"
        value={inputs.closed_share}
        shown={percent(inputs.closed_share)}
        range={[0, 0.5, 0.01]}
        hint="A target, not our measured rate. Evaluation has that."
        onChange={(v) => {
          set({ closed_share: v });
        }}
      />
      <Slider
        id="approved-share"
        label="Queue proposals approved unchanged"
        value={inputs.approved_share}
        shown={percent(inputs.approved_share)}
        range={[0, 1, 0.05]}
        onChange={(v) => {
          set({ approved_share: v });
        }}
      />
      <button
        type="button"
        className="ghost"
        onClick={() => {
          set(defaults);
        }}
      >
        Back to the defaults
      </button>
    </aside>
  );
}

const COUNTS = ["both", "desk"] as const;
type Count = (typeof COUNTS)[number];
const COUNT_LABELS: Record<Count, string> = {
  both: "Employees' time and the desk",
  desk: "The desk's hours only",
};

/** The break-even headline: when it pays back, or that it doesn't. */
function paysBack(month: number | null, years: number): string {
  if (month === null) {
    return `At these numbers FirstLine doesn't pay for itself within ${years.toString()} years`;
  }
  if (month <= 1) return "FirstLine pays for itself in its first month";
  return `FirstLine pays for itself in month ${Math.ceil(month).toString()}, and everything after is net`;
}

function Payback({ r, fixed }: Readonly<{ r: Roi; fixed: Fixed }>) {
  const [count, setCount] = useState<Count>("both");
  const b = breakEven(r, fixed, count === "desk");
  return (
    <Slide
      id="roi-breakeven"
      kicker="Break-even · month by month"
      title={paysBack(b.month, fixed.integration_years)}
      basis={`The integration, ${yearly(b.upfront)}, is paid before go-live; then each month adds a twelfth of the value and the running costs. ${count === "desk" ? "Only the desk's hours count: the money the service's budget sees." : "Employees' time counts as well as the desk's hours."}`}
      total={`${yearly(b.monthlyNet)} net a month`}
    >
      <Pills
        legend="Count"
        options={COUNTS}
        value={count}
        label={(c) => COUNT_LABELS[c]}
        onChange={setCount}
      />
      <BreakEvenChart b={b} />
    </Slide>
  );
}

function Deck({ data }: Readonly<{ data: RoiInputs }>) {
  const [inputs, setInputs] = useState<Inputs>(data.defaults);
  const set = (change: Partial<Inputs>) => {
    setInputs((now) => ({ ...now, ...change }));
  };
  const { fixed, families, sources } = data;
  const r = compute(inputs, fixed);
  const empTotal = partsTotal(r.employee);
  const deskTotal = partsTotal(r.desk);
  const biggestCost = [...r.cost].sort((a, b) => b.chf - a.chf)[0];
  const gone = families.filter((f) => f.quadrant === "eliminate");
  const goneChf = gone.reduce((s, f) => {
    const t = today(f, inputs, fixed);
    return s + t.desk + t.employee;
  }, 0);
  const worst = [...gone].sort((a, b) => b.share - a.share)[0];
  const basis = `${Math.round(r.tickets).toLocaleString("de-CH")} tickets a year: ${inputs.staff.toLocaleString("de-CH")} staff × ${inputs.tickets_per_person.toFixed(1)} a month × 12 · technician CHF ${inputs.tech_chf_per_hour.toString()}/h · employee CHF ${inputs.employee_chf_per_hour.toString()}/h`;
  return (
    <div className="roi">
      <Desk inputs={inputs} defaults={data.defaults} set={set} />
      <div className="deck">
        <Slide
          id="roi-answer"
          kicker="Value of FirstLine per year"
          title={`CorpLabs gets CHF ${r.ratio.toFixed(2)} back for every franc FirstLine costs`}
          basis={basis}
          total={`Net ${yearly(r.net)} a year`}
        >
          <Figures>
            <Figure
              value={yearly(r.value)}
              label="Value created, for employees and the desk"
            />
            <Figure
              value={yearly(r.costs)}
              label="What FirstLine costs: models, reviews, teaching, integration"
              tone="cost"
            />
            <Figure
              value={yearly(r.net)}
              label="Net value for CorpLabs"
              tone="net"
            />
            <Figure
              value={hours(r.desk_hours_month)}
              label="A month given back to the desk"
              tone="desk"
            />
          </Figures>
          <p className="data-note">
            <strong>A calculator, not a forecast.</strong> Every figure follows
            your numbers on the left. The tickets are synthetic, and what the
            agent measured lives in Evaluation.
          </p>
        </Slide>
        <Payback r={r} fixed={fixed} />
        <Slide
          id="roi-employee"
          kicker="Employees · value created"
          title={`Employees get ${hours(r.employee_hours_month)} a month back, worth ${yearly(empTotal)} a year`}
          basis={sources.minutes}
          total={yearly(empTotal)}
        >
          <Bar
            parts={r.employee}
            tone="employee"
            label="Employees' time given back, by part"
          />
        </Slide>
        <Slide
          id="roi-desk"
          kicker="The desk · hours released"
          title={`The desk gets ${hours(r.desk_hours_month)} a month back, about ${(r.desk_hours_month / HOURS_A_PERSON).toFixed(1)} people`}
          basis={`${Math.round(r.closed).toLocaleString("de-CH")} closed in the Assistant, ${Math.round(r.handed).toLocaleString("de-CH")} handed over, ${percent(inputs.approved_share)} of those approved unchanged`}
          total={yearly(deskTotal)}
        >
          <Bar
            parts={r.desk}
            tone="desk"
            label="The desk's hours released, by part"
          />
        </Slide>
        <Slide
          id="roi-cost"
          kicker="What it costs"
          title={`FirstLine costs ${yearly(r.costs)} a year, most of it ${biggestCost.label.toLowerCase()}`}
          basis={sources.costs}
          total={yearly(r.costs)}
        >
          <Bar
            parts={r.cost}
            tone="cost"
            label="What FirstLine costs, by part"
          />
        </Slide>
        <Slide
          id="roi-matrix"
          kicker="Value–irritant matrix · by kind of problem"
          title={`${gone.length.toString()} of ${families.length.toString()} kinds of problem help nobody: remove the cause, don't automate it`}
          basis="What each kind costs a year today, with no AI, on both sides. The quadrants are an assumption in backend/roi.py, with a reason each."
        >
          <Matrix families={families} inputs={inputs} fixed={fixed} />
        </Slide>
        <Slide
          id="roi-irritant"
          kicker="Quantifying the irritant"
          title={`${worst.name} and the rest cost ${yearly(goneChf)} a year, and exist only because something failed`}
          basis="Each ticket costs the reference desk's 35 technician and 20 employee minutes."
          total={yearly(goneChf)}
        >
          <Eliminate families={gone} inputs={inputs} fixed={fixed} />
        </Slide>
        <Slide
          id="roi-means"
          kicker="What it means"
          tone="dark"
          title="Automate what helps the employee. Remove what helps nobody."
        >
          <Figures>
            <Figure
              value={yearly(empTotal)}
              label="Employees' time given back"
              tone="employee"
            />
            <Figure
              value={yearly(deskTotal)}
              label="The desk's hours released"
              tone="desk"
            />
            <Figure
              value={yearly(goneChf)}
              label="Left on the table until the causes are removed"
              tone="net"
            />
          </Figures>
          <p>
            The best service is no service. FirstLine closes what employees can
            fix themselves and hands the rest over ready to work, and the kinds
            of problem that exist only because something failed are worth more
            removed than automated.
          </p>
        </Slide>
      </div>
    </div>
  );
}

/** The ROI Calculator: one desk at the reader's numbers, valued on both sides
 * against what FirstLine costs, as slides. It reads no evaluation. */
export function RoiPage() {
  const { data, error } = useLoad(api.roi);
  if (error) {
    return (
      <p className="notice alert" role="alert">
        {error}
      </p>
    );
  }
  if (!data) return <Loading label="Loading the ROI Calculator" slides={3} />;
  return <Deck data={data} />;
}

import { expect, it } from "vitest";
import { breakEven, compute } from "./roi";
import { fixed, inputs } from "./test-roi";

it("pays the integration up front, then gains each month's net", () => {
  const r = compute(inputs, fixed);
  const b = breakEven(r, fixed);
  expect(b.months).toHaveLength(37);
  expect(b.months[0]).toEqual({ month: 0, value: 0, cost: 30_000 });
  const running = (r.costs - 10_000) / 12;
  expect(b.monthlyNet).toBeCloseTo(r.value / 12 - running);
  expect(b.month).toBeCloseTo(30_000 / b.monthlyNet, 1);
  // Where the lines cross, value has caught up with cost.
  const after = b.months[Math.ceil(b.month ?? 0)];
  expect(after.value).toBeGreaterThanOrEqual(after.cost);
});

it("counts only the desk's hours when asked, and pays back later", () => {
  const r = compute(inputs, fixed);
  const both = breakEven(r, fixed);
  const desk = breakEven(r, fixed, true);
  expect(desk.monthlyNet).toBeLessThan(both.monthlyNet);
  expect(desk.month ?? Infinity).toBeGreaterThan(both.month ?? 0);
});

it("says it never pays back when a month costs more than it gives", () => {
  const r = compute({ ...inputs, staff: 10 }, fixed);
  expect(breakEven(r, fixed).month).toBeNull();
});

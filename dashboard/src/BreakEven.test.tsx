import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { BreakEvenChart } from "./BreakEven";
import { breakEven, compute } from "./roi";
import { fixed, inputs } from "./test-roi";

afterEach(cleanup);

it("marks the month it pays back, and reads any month on hover", () => {
  const b = breakEven(compute(inputs, fixed), fixed);
  const { container } = render(<BreakEvenChart b={b} />);
  const month = Math.ceil(b.month ?? 0).toString();
  expect(
    screen.getByRole("img", { name: /^Value overtakes cost in month/ }),
  ).toBeTruthy();
  expect(container.textContent).toContain(`Pays back in month ${month}`);
  expect(container.querySelector(".be-gain")).toBeTruthy();
  const hit = container.querySelector(".be-hit");
  if (!hit) throw new Error("no hit area");
  const svg = container.querySelector("svg");
  if (!svg) throw new Error("no chart");
  svg.getBoundingClientRect = () => ({ left: 0, width: 720 }) as DOMRect;
  fireEvent.pointerMove(hit, { clientX: 0 });
  expect(container.querySelector(".be-tip")?.textContent).toContain("Go-live");
  fireEvent.pointerLeave(hit);
  expect(container.querySelector(".be-tip")).toBeNull();
  expect(screen.getByRole("table").textContent).toContain("CHF 30'000");
});

it("draws no crossing when it never pays back", () => {
  const b = breakEven(compute({ ...inputs, staff: 10 }, fixed), fixed);
  const { container } = render(<BreakEvenChart b={b} />);
  expect(
    screen.getByRole("img", { name: /stays under cost for all 36 months/ }),
  ).toBeTruthy();
  expect(container.querySelector(".be-cross")).toBeNull();
  expect(container.querySelector(".be-gain")).toBeNull();
});

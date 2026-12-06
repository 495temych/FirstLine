import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { Badge } from "./Badge";
import { Loading } from "./Loading";
import { Num } from "./Num";

afterEach(cleanup);

it("animates only the characters that changed, and never on first render", () => {
  const { container, rerender } = render(<Num value="CHF 9'999" />);
  expect(container.querySelectorAll(".num-in")).toHaveLength(0);
  rerender(<Num value="CHF 10'000" />);
  expect(container.querySelector(".num-in")?.textContent).toBe("10'000");
  expect(screen.getByText("CHF 10'000").className).toBe("sr-only");
  rerender(<Num value="CHF 10'001" />);
  expect(container.querySelector(".num-in")?.textContent).toBe("1");
});

it("shows what is loading as the shape of its slides", () => {
  render(<Loading label="Loading the models" slides={3} />);
  const status = screen.getByRole("status", { name: "Loading the models" });
  expect(status.querySelectorAll(".skeleton")).toHaveLength(3);
});

it("gives a badge its tone, and a dot that pulses only while live", () => {
  const { container } = render(
    <>
      <Badge tone="good">Done</Badge>
      <Badge tone="info" live>
        Running
      </Badge>
    </>,
  );
  expect(screen.getByText("Done").className).toContain("badge-good");
  expect(container.querySelectorAll(".badge-dot.live")).toHaveLength(1);
});

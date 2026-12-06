import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Architecture } from "./Architecture";
import { BUILDS, HOP_MS } from "./architectureData";

afterEach(cleanup);

it("opens on Azure, planned, and names a piece's code when picked", () => {
  const { container } = render(<Architecture />);
  expect(container.textContent).toContain("not deployed yet");
  expect(container.textContent).toContain("Switzerland North, to confirm");
  const pieces = BUILDS.azure.pieces;
  expect(container.querySelectorAll(".arch-piece")).toHaveLength(pieces.length);
  expect(
    container.querySelector(".arch-flow")?.getAttribute("aria-hidden"),
  ).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "API Management" }));
  expect(screen.getByText("agent/models.py")).toBeTruthy();
  expect(container.querySelector(".arch-piece.picked")?.textContent).toContain(
    "API Management",
  );
  fireEvent.click(screen.getByRole("button", { name: "API Management" }));
  expect(screen.queryByText("agent/models.py")).toBeNull();
});

it("switches to the prototype, with its rules in code", () => {
  const { container } = render(<Architecture />);
  fireEvent.click(screen.getByRole("button", { name: "Prototype, live" }));
  expect(container.querySelectorAll(".arch-piece")).toHaveLength(
    BUILDS.prototype.pieces.length,
  );
  fireEvent.click(screen.getByRole("button", { name: "Rules in code" }));
  expect(screen.getByText("agent/rules.py")).toBeTruthy();
});

it("follows a request hop by hop, lighting its path", () => {
  vi.useFakeTimers();
  try {
    const { container } = render(<Architecture />);
    fireEvent.click(screen.getByRole("button", { name: "Follow a request" }));
    expect(screen.getByText(/^1 of 7\./)).toBeTruthy();
    expect(container.querySelector(".arch-piece.lit")?.textContent).toContain(
      "Dashboard",
    );
    expect(container.querySelector(".arch-piece.dim")).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(HOP_MS);
    });
    expect(screen.getByText(/^2 of 7\./)).toBeTruthy();
    // Each hop schedules the next once it's drawn.
    for (let i = 0; i < 6; i++) {
      act(() => {
        vi.advanceTimersByTime(HOP_MS);
      });
    }
    expect(
      screen.getByRole("button", { name: "Follow a request" }),
    ).toBeTruthy();
    expect(container.querySelector(".arch-piece.dim")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it("switches to the demo, which has no API or model behind it", () => {
  const { container } = render(<Architecture />);
  fireEvent.click(screen.getByRole("button", { name: "Demo, recorded" }));
  expect(container.textContent).toContain("Recorded runs");
  expect(container.textContent).not.toContain("Gemini 3.1 Flash-Lite");
  expect(screen.getByRole("button", { name: "Follow the demo" })).toBeTruthy();
});

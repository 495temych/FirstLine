import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Tour } from "./Tour";

const go = vi.fn();

beforeEach(() => {
  go.mockClear();
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});

afterEach(cleanup);

const click = (name: string | RegExp) => {
  fireEvent.click(screen.getByRole("button", { name }));
};

it("walks the five chapters, opening each one's view", () => {
  render(<Tour go={go} />);
  click("Take the 5-minute tour");
  expect(screen.getByText("Chapter 1 of 5")).toBeDefined();
  expect(go).toHaveBeenLastCalledWith("assistant", undefined);
  click("Next");
  expect(go).toHaveBeenLastCalledWith("queue", undefined);
  click("Back");
  click("Next");
  click("Next");
  click("Next");
  expect(go).toHaveBeenLastCalledWith("evaluation", undefined);
  click("Back");
  expect(
    screen.getByRole("heading", { name: "Is it worth it?" }),
  ).toBeDefined();
  click("Next");
  click("Next");
  click("Finish");
  expect(
    screen.getByRole("button", { name: "Take the 5-minute tour" }),
  ).toBeDefined();
  expect(window.localStorage.getItem("firstline-tour")).toBeNull();
});

it("resumes where the reader skipped, and starts again", () => {
  render(<Tour go={go} />);
  click("Take the 5-minute tour");
  click("Next");
  click("Next");
  click("Skip the tour");
  cleanup();
  render(<Tour go={go} />);
  click("Resume the tour, 3 of 5");
  expect(screen.getByText("Chapter 3 of 5")).toBeDefined();
  click("Start again");
  expect(screen.getByText("Chapter 1 of 5")).toBeDefined();
});

it("opens at the start for a shared tour link", () => {
  window.history.replaceState(null, "", "/?tour=1");
  render(<Tour go={go} />);
  expect(
    screen.getByRole("heading", { name: "Ask as an employee" }),
  ).toBeDefined();
});

it("still works when the browser keeps nothing", () => {
  const getItem = vi
    .spyOn(Storage.prototype, "getItem")
    .mockImplementation(() => {
      throw new Error("blocked");
    });
  const setItem = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw new Error("blocked");
    });
  render(<Tour go={go} />);
  click("Take the 5-minute tour");
  expect(screen.getByText("Chapter 1 of 5")).toBeDefined();
  getItem.mockRestore();
  setItem.mockRestore();
});

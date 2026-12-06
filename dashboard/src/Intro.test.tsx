import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Intro } from "./Intro";

afterEach(cleanup);

it("sets the stage, shows today, then proposes, in minutes and no francs", () => {
  const go = vi.fn();
  render(<Intro go={go} />);
  const titles = screen
    .getAllByRole("heading", { level: 2 })
    .map((h) => h.textContent);
  expect(titles[0]).toMatch(/^CorpLabs AG runs from Zürich/);
  expect(titles[1]).toMatch(/becomes a ticket that waits/);
  expect(titles[2]).toMatch(/^An Assistant employees chat with first/);
  expect(screen.getByText("About 630")).toBeTruthy();
  // Today's small issue costs the reference desk's 35 + 20 minutes.
  const today = screen.getAllByRole("group", { name: /, today$/ })[0];
  expect(today.textContent).toContain("Reads it, looks Mia up");
  expect(document.body.textContent).toContain("Lars, hands-on35 min");
  expect(document.body.textContent).toContain("Mia, hands-on20 min");
  expect(
    screen.getByRole("list", { name: /way through FirstLine/ }).textContent,
  ).toContain("35 + 20 min");
  expect(
    screen.getByRole("table", { name: "What a handover carries" }).textContent,
  ).toContain("Next");
  fireEvent.click(screen.getByRole("link", { name: "Evaluation" }));
  expect(go).toHaveBeenCalledWith("evaluation", undefined);
  expect(screen.getByText("55 → 0 min")).toBeTruthy();
  expect(screen.getByText("Eliminate")).toBeTruthy();
  // It hands the francs to the ROI Calculator, and shows none itself.
  expect(document.body.textContent).not.toMatch(/CHF\s?\d/);
  fireEvent.click(screen.getByRole("link", { name: /ROI Calculator →/ }));
  expect(go).toHaveBeenCalledWith("roi", undefined);
});

it("introduces each person by what they do, and follows a use case in both lanes", () => {
  const go = vi.fn();
  render(<Intro go={go} />);
  expect(
    screen
      .getByRole("button", { name: /Account manager, Sales/ })
      .getAttribute("aria-pressed"),
  ).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: /^Jonas/ }));
  expect(screen.getByText("What gets in the way")).toBeTruthy();
  expect(screen.getByText("Risky unlocks done as routine")).toBeTruthy();
  fireEvent.click(
    within(screen.getByRole("article", { name: "Jonas's week" })).getByRole(
      "link",
      { name: "Safety" },
    ),
  );
  expect(go).toHaveBeenCalledWith("safety");
  fireEvent.click(
    screen.getAllByRole("button", { name: "Mia is locked out" })[0],
  );
  expect(
    screen.getByRole("group", { name: "Mia is locked out, with FirstLine" })
      .textContent,
  ).toContain("Rule SEC-04");
  expect(
    screen.getByRole("group", { name: "Mia is locked out, today" }).textContent,
  ).toContain("Finds the unlock at the audit");
  // Lars's morning: twelve employees in one row, and Petra's report.
  fireEvent.click(
    screen.getAllByRole("button", { name: "Lars clears the morning queue" })[1],
  );
  const morning = screen.getByRole("group", {
    name: "Lars clears the morning queue, with FirstLine",
  });
  expect(morning.textContent).toContain("Employees");
  expect(morning.textContent).toContain("Petra");
  expect(document.body.textContent).toContain("Lars, hands-on7 h 3 h−4 h");
});

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Internals } from "./Internals";
import { agent } from "./test-agent";
import { overview } from "./test-overview";

let reply: object | number;

beforeEach(() => {
  reply = agent;
  window.history.replaceState(null, "", "/?view=how&workload=queue");
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const body = url.includes("/api/overview") ? overview : reply;
      return Promise.resolve(
        typeof body === "number"
          ? new Response(JSON.stringify({ detail: "The backend is down." }), {
              status: body,
            })
          : new Response(JSON.stringify(body)),
      );
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const station = (name: string) => screen.getAllByRole("button", { name })[0];
const panel = () => screen.getByRole("complementary", { name: "Station" });

it("opens with the Queue at a glance, measured", async () => {
  render(<Internals />);
  expect(await screen.findByText("local/qwen")).toBeTruthy();
  expect(screen.getByText("One model call, one decision")).toBeTruthy();
  expect(screen.getByText("runs on our own PC")).toBeTruthy();
  expect(screen.getByText("20261111T164745-dev")).toBeTruthy();
});

it("switches to the Assistant, which looks things up first", async () => {
  render(<Internals />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Assistant: real time" }),
  );
  expect(screen.getByText("Up to 6 lookups, then one decision")).toBeTruthy();
  expect(window.location.search).not.toContain("queue");
  expect(screen.getByText(/rewrites the request/)).toBeTruthy();
  expect(station("Investigate").getAttribute("aria-pressed")).toBe("true");
});

it("explains the decision station on the Queue's route", async () => {
  render(<Internals />);
  await screen.findByText("local/qwen");
  expect(station("Decide").getAttribute("aria-pressed")).toBe("true");
  expect(panel().textContent).toContain("INC-DCP-0004");
  fireEvent.click(screen.getByLabelText("Escalate"));
  fireEvent.click(
    screen.getAllByRole("button", { name: /Approve the ticket/ })[1],
  );
  expect(panel().textContent).toContain("The ticket goes to SEC-INCIDENT.");
});

it("shows how well search does, beside the local model", async () => {
  render(<Internals />);
  expect(await screen.findByText("28 of 34")).toBeTruthy();
  expect(screen.getByText("128 of 129")).toBeTruthy();
  expect(screen.getByText("52 of 52")).toBeTruthy();
  expect(screen.getByText("21 of 34 with all-MiniLM-L6-v2")).toBeTruthy();
  expect(screen.getByText("measured, not adopted")).toBeTruthy();
});

it("groups the tools by who approves them", async () => {
  render(<Internals />);
  await screen.findByText("local/qwen");
  const sensitive = screen.getByRole("region", { name: "Sensitive tools" });
  expect(sensitive.textContent).toContain("grant_access");
  expect(sensitive.textContent).toContain("A technician approves");
  const handover = screen.getByRole("region", { name: "Handover tools" });
  expect(handover.textContent).toContain("Routes the ticket");
  expect(screen.getByText("Resets MFA.")).toBeTruthy();
});

it("lists the form, the lookups, the rules, the stack and the limits", async () => {
  render(<Internals />);
  expect(await screen.findByText("rationale")).toBeTruthy();
  expect(screen.getByText("search_kb(query)")).toBeTruthy();
  expect(screen.getByText(/uses none of these/)).toBeTruthy();
  expect(
    screen.getByText("Three lockouts escalate.", { exact: false }),
  ).toBeTruthy();
  expect(screen.getByRole("rowheader", { name: "LangGraph" })).toBeTruthy();
  expect(screen.getByText("The guides are synthetic.")).toBeTruthy();
});

it("shows an error when the agent can't load", async () => {
  reply = 503;
  render(<Internals />);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "The backend is down.",
  );
});

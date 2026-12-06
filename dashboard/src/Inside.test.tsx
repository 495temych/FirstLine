import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { KnowledgeBase } from "./KnowledgeBase";
import { Safety } from "./Safety";
import { knowledge, safety } from "./test-inside";

let replies: Record<string, object | number>;

beforeEach(() => {
  replies = { "/api/knowledge": knowledge, "/api/safety": safety };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const answer = replies[url];
      return Promise.resolve(
        typeof answer === "number"
          ? new Response(JSON.stringify({ detail: "The backend is down." }), {
              status: answer,
            })
          : new Response(JSON.stringify(answer)),
      );
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("opens on the weakest playbook, by section, with how each part was used", async () => {
  render(<KnowledgeBase />);
  expect(
    await screen.findByRole("heading", {
      name: /2 playbooks teach the Queue. It's weakest on VPN access with GlobalProtect, right on 5 of 12 tickets, and Certificate expiry has no article: escalated 28 of 28 times, to the right team 0/,
    }),
  ).toBeDefined();
  const page = within(
    screen.getByRole("article", { name: "VPN access with GlobalProtect" }),
  );
  expect(page.getByText(/Owned by network/)).toBeDefined();
  expect(page.getByText(/Right in full on 5 of its 12/)).toBeDefined();
  const leads = (name: string) =>
    page.getByRole("rowheader", { name }).parentElement?.textContent;
  expect(leads("Stale VPN profile")).toContain("reset_vpn_profile");
  expect(leads("Stale VPN profile")).toContain("5, 4");
  expect(leads("Gateway outage")).toContain("NET-VPN");
  expect(page.getByRole("heading", { name: "Symptoms" })).toBeDefined();
  expect(page.getByText("Found by search on 11 tickets")).toBeDefined();
  expect(page.getByText("Proposed on 6 tickets, right on 4")).toBeDefined();
});

it("marks weak articles in the list and says when one has no record", async () => {
  render(<KnowledgeBase />);
  const list = within(
    await screen.findByRole("navigation", { name: "Articles" }),
  );
  expect(list.getByText("5 of 12").className).toContain("badge-warn");
  fireEvent.click(list.getByText("Microsoft Teams"));
  const page = within(screen.getByRole("article", { name: "Microsoft Teams" }));
  expect(page.getByText(/has no record/)).toBeDefined();
  expect(
    list
      .getByText("Microsoft Teams")
      .closest("button")
      ?.getAttribute("aria-current"),
  ).toBe("page");
});

it("reads policies and reference articles in full, tables included", async () => {
  render(<KnowledgeBase />);
  fireEvent.click(await screen.findByText("SEC-04: Account lockout"));
  const page = within(
    screen.getByRole("article", { name: "SEC-04: Account lockout" }),
  );
  expect(page.getByText(/Owned by Security/)).toBeDefined();
  expect(page.getByRole("cell", { name: "SEC-INCIDENT" })).toBeDefined();
});

it("lists the families no playbook covers, with where they should go", async () => {
  render(<KnowledgeBase />);
  const list = within(
    await screen.findByRole("navigation", { name: "Articles" }),
  );
  expect(list.getByText("0 of 28 routed")).toBeDefined();
  fireEvent.click(list.getByText("Certificate expiry"));
  const page = within(
    screen.getByRole("article", { name: "Certificate expiry" }),
  );
  expect(
    page.getByText(/escalated 28 and sent 0 to the right team/),
  ).toBeDefined();
  expect(
    page.getByRole("rowheader", { name: "Expired TLS certificate" })
      .parentElement?.textContent,
  ).toContain("APP-SUPPORT");
});

it("says who enforces each rule, and marks the instructions", async () => {
  render(<Safety />);
  expect(
    await screen.findByRole("heading", {
      name: /1 of 2 rules are enforced in code/,
    }),
  ).toBeDefined();
  const rules = within(
    screen.getByRole("region", { name: "Who enforces each rule" }),
  );
  expect(rules.getByText("Instructions only").className).toContain(
    "enforce-instructions",
  );
  expect(rules.getByText("confirm_fix").tagName).toBe("CODE");
});

it("shows the rules tickets, fairness by group, and the gaps it owns up to", async () => {
  render(<Safety />);
  await screen.findByRole("heading", { name: /rules are enforced in code/ });
  expect(screen.getByText("88%")).toBeDefined();
  expect(screen.getByText("Not yet")).toBeDefined();
  expect(screen.getByText("Milan")).toBeDefined();
  expect(
    screen.getByText(/the Assistant doesn't say it's an AI/),
  ).toBeDefined();
});

it("shows an error when a view can't load", async () => {
  replies["/api/safety"] = 503;
  replies["/api/knowledge"] = 503;
  render(<Safety />);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "The backend is down.",
  );
  cleanup();
  render(<KnowledgeBase />);
  expect((await screen.findByRole("alert")).textContent).toContain(
    "The backend is down.",
  );
});

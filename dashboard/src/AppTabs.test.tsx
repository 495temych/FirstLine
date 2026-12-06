/* The views that hold tabs: The agent with its Architecture, and the knowledge
   base with Retrieval, plus the audit trail's own view. */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { agent } from "./test-agent";
import { overview } from "./test-overview";
import { emptyQueue, examples, requesters, stats } from "./test-data";

const replies: Record<string, object> = {
  "/api/health": { status: "ok", api_key: true },
  "/api/requesters": requesters,
  "/api/examples": examples,
  "/api/stats": stats,
  "/api/queue": emptyQueue,
  "/api/overview": overview,
  "/api/agent": agent,
  "/api/audit": { entries: [], counts: {} },
};

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(new Response(JSON.stringify(replies[url] ?? {}))),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = (name: string) => {
  const sidebar = screen.getByRole("navigation", { name: "Views" });
  fireEvent.click(within(sidebar).getByRole("link", { name }));
};

it("opens The agent's internals, with its architecture a tab away", async () => {
  render(<App />);
  open("The agent");
  expect(window.location.search).toBe("?view=how");
  expect(
    await screen.findByRole("heading", { name: "At a glance" }),
  ).toBeDefined();
  const tabs = screen.getByRole("navigation", { name: "The agent tabs" });
  fireEvent.click(within(tabs).getByRole("link", { name: "Architecture" }));
  expect(window.location.search).toBe("?view=how&tab=architecture");
  expect(
    screen.getByRole("heading", { name: /three places to run it/ }),
  ).toBeDefined();
});

it("opens Retrieval, now a knowledge base tab, from its old links", () => {
  window.history.replaceState(null, "", "/?view=retrieval");
  render(<App />);
  const sidebar = screen.getByRole("navigation", { name: "Views" });
  expect(
    within(sidebar)
      .getByRole("link", { name: "Knowledge base" })
      .getAttribute("aria-current"),
  ).toBe("page");
  const tabs = screen.getByRole("navigation", { name: "Knowledge base tabs" });
  expect(
    within(tabs)
      .getByRole("link", { name: "Retrieval" })
      .getAttribute("aria-current"),
  ).toBe("page");
});

it("opens the audit trail for the security officer", () => {
  render(<App />);
  open("Audit trail");
  expect(window.location.search).toBe("?view=audit");
});

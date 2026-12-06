import { expect, it } from "vitest";
import { groups, labelOf, tabFrom, tabsOf, viewFrom } from "./nav";

it("opens on the Assistant, where an employee starts", () => {
  expect(viewFrom("")).toBe("assistant");
  expect(viewFrom("?view=nowhere")).toBe("assistant");
  expect(viewFrom("?tour=1")).toBe("assistant");
  expect(viewFrom("?run=run1")).toBe("assistant");
});

it("sends the Business case's, Cockpit's and Money's old links to the ROI Calculator", () => {
  expect(viewFrom("?view=business&tab=triage")).toBe("roi");
  expect(viewFrom("?view=cockpit")).toBe("roi");
  expect(viewFrom("?view=money")).toBe("roi");
  expect(labelOf("roi")).toBe("ROI Calculator");
});

it("names the groups and the evaluation in the reader's words", () => {
  expect(groups.map((g) => g.label)).toEqual([
    "Start here",
    "Try it",
    "Is it worth it?",
    "How does it work?",
  ]);
  expect(labelOf("evaluation")).toBe("Evaluation");
  expect(tabsOf("evaluation")).toEqual([]);
  expect(tabsOf("knowledge").map((t) => t.label)).toEqual([
    "Wiki",
    "Retrieval",
    "Tickets",
  ]);
  expect(viewFrom("?view=evidence")).toBe("evaluation");
  expect(viewFrom("?view=models")).toBe("models");
  expect(tabFrom("?view=playbooks")).toBe("wiki");
  expect(viewFrom("?view=harness")).toBe("how");
  expect(tabsOf("how").map((t) => t.label)).toEqual(["Inside", "Architecture"]);
});

it("keeps Retrieval's old links, now a tab of the knowledge base", () => {
  expect(viewFrom("?view=retrieval")).toBe("knowledge");
  expect(tabFrom("?view=retrieval")).toBe("retrieval");
  expect(viewFrom("?view=knowledge&tab=retrieval")).toBe("knowledge");
  expect(tabFrom("?view=knowledge&tab=retrieval")).toBe("retrieval");
});

it("gives the security officer a view of their own", () => {
  expect(labelOf("audit")).toBe("Audit trail");
  expect(viewFrom("?view=traces")).toBe("audit");
  expect(viewFrom("?view=architecture")).toBe("how");
  expect(tabFrom("?view=architecture")).toBe("architecture");
});

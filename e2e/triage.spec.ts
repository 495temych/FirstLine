import { expect, test, type Page } from "@playwright/test";

// The web fonts are slow to load, and a test has no need of them.
test.beforeEach(async ({ page }) => {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.abort(),
  );
});

/** Presses and holds a button that asks to be held, such as "Run fix", until
 * it confirms and goes away. */
async function hold(page: Page, name: string) {
  const button = page.getByRole("button", { name });
  await button.hover();
  await page.mouse.down();
  await expect(button).toBeHidden();
  await page.mouse.up();
}

/** Opens a view through the sidebar, from the menu at phone width, or a tab
 * inside the view that's open. */
async function open(page: Page, name: string) {
  // At phone width the sidebar is hidden until the menu opens it.
  const side = page
    .getByRole("navigation", { name: "Views", includeHidden: true })
    .getByRole("link", { name, exact: true, includeHidden: true });
  if ((await side.count()) === 0) {
    await page.getByRole("link", { name, exact: true }).click();
    return;
  }
  const menu = page.getByRole("button", { name: "Menu" });
  if (await menu.isVisible()) await menu.click();
  await side.click();
}

async function triage(page: Page, ticket: string, requester = "s.keller") {
  await page.goto("/");
  await open(page, "Assistant");
  await page.getByLabel("Who is asking").selectOption(requester);
  await page.getByLabel("Describe the issue").fill(ticket);
  await page.getByRole("button", { name: "Triage this ticket" }).click();
}

/** The path the agent chose, as its reply names it. */
const chosen = (page: Page) =>
  page.getByRole("region", { name: "FirstLine's reply" }).locator(".path-name");

/** The card where a person decides. */
const gate = (page: Page) =>
  page.getByRole("region", { name: "Waiting for you" });

const steps = (page: Page) =>
  page.getByRole("list", { name: "The agent's steps" }).getByRole("listitem");

/** Opens the steps, which fold into their summary once the agent decides. */
async function openSteps(page: Page) {
  await page.getByRole("button", { name: /^Used / }).click();
}

test("a fix runs only after confirmation", async ({ page }) => {
  await triage(page, "fix my VPN");
  await expect(chosen(page)).toHaveText("Auto-fix");
  await expect(page.getByText("Fix ran (simulated)")).toBeHidden();
  await hold(page, "Run fix");
  await expect(page.getByText("Fix ran (simulated)")).toBeVisible();
});

test("a declined fix gives a pre-filled ticket", async ({ page }) => {
  await triage(page, "fix my VPN");
  await page.getByRole("button", { name: "Decline fix" }).click();
  await expect(page.getByText(/no new model call/)).toBeVisible();
  await page
    .getByRole("button", { name: "Create ticket", exact: true })
    .click();
  await expect(page.getByText(/Ticket INC\d+ created/)).toBeVisible();
});

test("the same lockout goes to security only for a repeat lockout", async ({
  page,
}) => {
  await triage(page, "I'm locked out of my account", "s.keller");
  await expect(page.getByText("Changed by a rule: SEC-04.")).toBeVisible();
  await expect(
    gate(page).getByText("SEC-INCIDENT", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Run fix" })).toBeHidden();

  await triage(page, "I'm locked out of my account", "m.huber");
  await expect(
    page.getByText("Changed by a rule: Sensitive fix."),
  ).toBeVisible();
  await expect(
    gate(page).getByText("DESK-SUPPORT", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Run fix" })).toBeHidden();
});

test("a ticket the Assistant can't close waits in the Queue for a technician", async ({
  page,
}) => {
  await triage(page, "lockout again");
  await page
    .getByRole("button", { name: "Create ticket", exact: true })
    .click();
  const sent = page.getByText(/Ticket INC\d+ created \(simulated\) and sent/);
  const number = /INC\d+/.exec((await sent.textContent()) ?? "")?.[0] ?? "";
  expect(number).not.toBe("");
  await page.getByRole("button", { name: "See it in the Queue" }).click();
  await expect(page).toHaveURL(/view=queue/);
  const drawer = page.getByRole("complementary", { name: "Ticket" });
  await expect(
    drawer.getByText(/confirmed this ticket in the Assistant/),
  ).toBeVisible();
  await drawer
    .getByRole("button", { name: "Confirm for SEC-INCIDENT" })
    .click();
  await expect(
    page.locator(".column-closed .card", { hasText: number }),
  ).toBeVisible();
});

test("an escalation waits for confirmation", async ({ page }) => {
  await triage(page, "lockout again");
  await expect(
    gate(page).getByText("SEC-INCIDENT", { exact: true }),
  ).toBeVisible();
  const handover = gate(page).getByRole("region", {
    name: "Handover to SEC-INCIDENT",
  });
  await expect(
    handover.getByText("Find the device that sends the old password."),
  ).toBeVisible();
  await expect(handover.getByText(/Immediate/)).toBeVisible();
  await page.getByRole("button", { name: "Don't create ticket" }).click();
  await expect(page.getByText("No ticket created.")).toBeVisible();
});

test("failed self-serve steps go to a ticket", async ({ page }) => {
  await triage(page, "steps for my dock");
  await expect(chosen(page)).toHaveText("Self-serve");
  await page.getByRole("button", { name: /It didn't/ }).click();
  await page
    .getByRole("button", { name: "Create ticket", exact: true })
    .click();
  await expect(page.getByText(/Ticket INC\d+ created/)).toBeVisible();
});

test("self-serve steps can resolve a ticket", async ({ page }) => {
  await triage(page, "steps for my dock");
  await page.getByRole("button", { name: "This resolved it" }).click();
  await expect(page.getByText("Marked as resolved.")).toBeVisible();
});

test("an out-of-scope ticket takes no action", async ({ page }) => {
  await triage(page, "the weather");
  await expect(page.getByText(/no action was taken/)).toBeVisible();
});

test("the reply shows each step of the loop, then waits", async ({ page }) => {
  await triage(page, "I'm locked out of my account", "s.keller");
  const reply = page.getByRole("region", { name: "FirstLine's reply" });
  await expect(reply.locator(".sender")).toContainText("Working");
  const gate = page.getByRole("region", { name: "Waiting for you" });
  await expect(gate).toBeVisible();
  await openSteps(page);
  await expect(steps(page).locator(".check-label")).toHaveText([
    "Search the knowledge base",
    "Look up the requester",
    "Run the check account-lockout-source-check",
    "Decide",
    "Apply the rules: SEC-04 changed it",
  ]);
  await expect(
    gate.getByRole("button", { name: "Create ticket", exact: true }),
  ).toBeVisible();
  await page.reload();
  await openSteps(page);
  await expect(steps(page)).toHaveCount(5);
  await expect(gate).toBeVisible();
});

test("a step opens from the keyboard to show what it read", async ({
  page,
}) => {
  await triage(page, "I'm locked out of my account", "s.keller");
  await openSteps(page);
  const lookup = steps(page).filter({ hasText: "Look up the requester" });
  await expect(lookup.getByText(/2 lockouts in 24 hours/)).toBeVisible();
  await expect(lookup.getByText("lookup_requester")).toBeHidden();
  await lookup.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(lookup.getByText("lookup_requester")).toBeVisible();
});

test("a real example ticket comes with its requester", async ({ page }) => {
  await page.goto("/");
  await open(page, "Assistant");
  const examples = page.getByRole("list", { name: "Real tickets" });
  await examples.getByRole("button").first().click();
  const text = await page.getByLabel("Describe the issue").inputValue();
  expect(text.length).toBeGreaterThan(0);
  const who = await page.getByLabel("Who is asking").inputValue();
  await page.getByRole("button", { name: "Triage this ticket" }).click();
  await expect(page.locator(".from-person .sender").first()).toContainText(who);
  await openSteps(page);
  await expect(steps(page).first()).toBeVisible();
});

test("a gate survives a reload", async ({ page }) => {
  await triage(page, "fix my VPN");
  await expect(page.getByRole("button", { name: "Run fix" })).toBeVisible();
  await page.reload();
  await hold(page, "Run fix");
  await expect(page.getByText("Fix ran (simulated)")).toBeVisible();
});

test("each group shows its views, and a saved evaluation", async ({ page }) => {
  await page.goto("/");
  await open(page, "ROI Calculator");
  await expect(
    page.getByText(/back for every franc FirstLine costs/),
  ).toBeVisible();
  await expect(page).toHaveURL(/view=roi/);
  await open(page, "Models");
  await expect(
    page.getByText(/No model has a development run yet/),
  ).toBeVisible();
  await open(page, "Evaluation");
  await page.getByRole("button", { name: "Queue: overnight batch" }).click();
  await expect(
    page.getByRole("heading", { name: /No run on desk tickets/ }),
  ).toBeVisible();
  await expect(page.getByText(/classifier/i)).toHaveCount(0);
  await expect(
    page.getByRole("table", { name: /Decision matrix/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Unfamiliar problems" }),
  ).toHaveAttribute("aria-pressed", "true");
});

test("a shared link opens its view, and back returns", async ({ page }) => {
  await page.goto("/?view=retrieval");
  await expect(
    page.getByRole("link", { name: "Retrieval", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await open(page, "Tickets");
  await expect(page).toHaveURL(/view=knowledge&tab=tickets/);
  await page.goBack();
  await expect(page).toHaveURL(/view=retrieval/);
});

test("the tickets tab can be filtered", async ({ page }) => {
  await page.goto("/");
  await open(page, "Knowledge base");
  await open(page, "Tickets");
  await expect(page.getByText("206 of 206 tickets")).toBeVisible();
  await page.getByRole("button", { name: "records" }).click();
  await expect(page.getByText("5 of 206 tickets")).toBeVisible();
  await page.getByRole("button", { name: "records" }).click();
  await page.getByLabel("Family").selectOption("VPN access");
  await expect(page.getByText("12 of 206 tickets")).toBeVisible();
  await page.getByLabel("Cause").selectOption("Stale VPN profile");
  await expect(page.getByText("1 of 206 tickets")).toBeVisible();
});

test("the page fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await triage(page, "fix my VPN");
  await expect(page.getByRole("button", { name: "Run fix" })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the queue works a batch and waits for a technician", async ({ page }) => {
  await page.goto("/");
  await open(page, "Queue");
  await page
    .getByRole("button", { name: /Load 8 tickets from the service desk/ })
    .click();
  // Tickets the Assistant sent in other tests wait here too.
  const waiting = page
    .locator(".column-review .card")
    .filter({ hasNot: page.locator(".from-assistant") });
  await expect(waiting).toHaveCount(8);
  await waiting.first().click();
  await expect(page.getByText(/Tracing is off/)).toBeVisible();
  await page.getByRole("button", { name: /^Approve and/ }).click();
  await expect(waiting).toHaveCount(7);
  await expect(
    page
      .locator(".column-closed .card")
      .filter({ hasNot: page.locator(".from-assistant") })
      .locator(".chip-approved"),
  ).toHaveCount(1);
  await expect(
    page.getByRole("region", { name: "How the batch went" }),
  ).toContainText("1 of 1");
});

test("the queue fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await open(page, "Queue");
  await expect(page.getByText(/waiting at the desk/)).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("how it works follows a ticket along its route", async ({ page }) => {
  await page.goto("/");
  await open(page, "The agent");
  await expect(page.getByRole("heading", { name: "Route" })).toBeVisible();
  await page.getByLabel("Escalate").check();
  await page
    .getByRole("button", { name: /Approve the ticket/ })
    .first()
    .click();
  await expect(page.getByText("A person decides here.")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("retrieval shows its scores and runs a search", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await open(page, "Knowledge base");
  await open(page, "Retrieval");
  await expect(
    page.getByText(/Both workloads search the same way/),
  ).toBeVisible();
  await page
    .getByLabel("A request, as someone would write it")
    .fill("My VPN drops");
  await page
    .getByRole("button", { name: "Search the knowledge base, free" })
    .click();
  await expect(page.getByText("The knowledge base is empty.")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the model benchmark fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await open(page, "Models");
  await expect(
    page.getByText(/No model has a development run yet/),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the ROI Calculator moves with its sliders and fits a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await open(page, "ROI Calculator");
  const answer = page.getByRole("heading", { name: /for every franc/ });
  const before = await answer.textContent();
  await page.getByLabel("Staff").fill("2000");
  await expect(answer).not.toHaveText(before ?? "");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the agent's internals switch workload and fit a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await open(page, "The agent");
  await expect(
    page.getByRole("heading", { name: "At a glance" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Queue: overnight batch" }).click();
  await expect(page).toHaveURL(/workload=queue/);
  await expect(page.getByText(/rewrites the request/)).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Sensitive tools" }),
  ).toContainText("A technician approves");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("knowledge base and safety answer first and fit a phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await open(page, "Knowledge base");
  await expect(page.getByText(/playbooks teach the Queue/)).toBeVisible();
  await page.getByText("Escalation queues", { exact: true }).click();
  await expect(page.getByRole("cell", { name: "SEC-INCIDENT" })).toBeVisible();
  const wide = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(wide).toBeLessThanOrEqual(0);
  await open(page, "Safety");
  await expect(page.getByText(/rules are enforced in code/)).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the tour walks the story and can be resumed", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Take the 5-minute tour" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page).toHaveURL(/view=roi/);
  await page.getByRole("button", { name: "Skip the tour" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Resume the tour, 3 of 5" }).click();
  await expect(page.getByText("Chapter 3 of 5")).toBeVisible();
});

test("the audit trail lists each decision with who made it", async ({
  page,
}) => {
  // The Queue's test, before this one, loaded a batch onto the shared board.
  await page.goto("/");
  await open(page, "Audit trail");
  await expect(page).toHaveURL(/view=audit/);
  await expect(
    page.getByRole("heading", { name: /decisions were made by a person/ }),
  ).toBeVisible();
  await expect(page.getByText("The agent proposed")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "What the model read" }),
  ).toBeVisible();
});

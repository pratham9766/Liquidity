import { test, expect, type Page } from "@playwright/test";

test.skip(!process.env.LIQUIDITY_E2E_URL, "Use a disposable backend and set LIQUIDITY_E2E_URL");
const suffix = Date.now().toString(36);
const password = "a sufficiently long lab test password";
const origin = process.env.LIQUIDITY_E2E_URL || "http://127.0.0.1:3001";
async function register(page: Page, username: string) {
  await page.goto("/register");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Email address").fill(`${username}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Research overview" })).toBeVisible();
}
async function advance(page: Page) {
  await page.getByRole("button", { name: "Continue" }).click();
}

test("publish, validate, review and compare immutable strategy versions", async ({ page, browser }) => {
  await register(page, `labowner_${suffix}`);
  await page.getByRole("button", { name: "New repository" }).click();
  await page.getByLabel("Repository name").fill("Strategy research");
  await page.getByRole("button", { name: "Create repository", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Strategy research" })).toBeVisible();
  const repoId = page.url().split("/").at(-1)!;
  await page.getByRole("link", { name: "New strategy" }).click();
  await page.getByLabel("Strategy name").fill("RSI reversal");
  await page.getByLabel("Description").fill("A bounded RSI entry with a crossover exit.");
  await advance(page);
  await page.getByLabel("Instrument").selectOption("XAUUSD");
  await advance(page);
  await page.getByLabel("Left side").selectOption("rsi");
  await page.getByLabel("Right side").selectOption("constant");
  await page.getByLabel("Value", { exact: true }).fill("30");
  await page.getByLabel("Comparison").selectOption("crosses_below");
  await page.getByRole("button", { name: "JSON", exact: true }).click();
  const editor = page.getByLabel("Strategy DSL JSON");
  const original = await editor.inputValue();
  await editor.fill('{"broken":');
  await page.getByRole("button", { name: "Visual", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Cannot switch" })).toContainText("preserved");
  await editor.fill(original);
  await page.getByRole("button", { name: "Format JSON" }).click();
  await page.getByRole("button", { name: "Visual", exact: true }).click();
  await advance(page);
  await page.getByRole("button", { name: "Add exit condition" }).click();
  await advance(page);
  await page.getByLabel("Risk per trade (%)").fill("0.5");
  await advance(page);
  await expect(page.getByText("RSI(14) crosses below 30")).toBeVisible();
  if (process.env.LIQUIDITY_E2E_SCREENSHOTS) await page.screenshot({ path: "../storage/strategy-review.png", fullPage: true });

  await page.route("**/api/gateway/repositories/*/strategy-validation", route => route.fulfill({
    status: 503, contentType: "application/json", body: JSON.stringify({ error: { message: "Validation unavailable" } }),
  }));
  await page.getByRole("button", { name: "Validate with backend" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Validation unavailable" })).toBeVisible();
  await page.unroute("**/api/gateway/repositories/*/strategy-validation");
  await page.getByRole("button", { name: "Validate with backend" }).click();
  await expect(page.getByRole("status")).toContainText("backend validated");
  await page.getByRole("button", { name: "Save strategy" }).click();
  await expect(page.getByRole("heading", { name: "RSI reversal" })).toBeVisible();
  const strategyId = page.url().split("/").at(-1)!;
  await expect(page.getByText("XAUUSD", { exact: true })).toBeVisible();
  if (process.env.LIQUIDITY_E2E_SCREENSHOTS) await page.screenshot({ path: "../storage/strategy-detail.png", fullPage: true });
  const invalid = await page.request.post(`/api/gateway/repositories/${repoId}/strategy-validation`, {
    headers: { Origin: origin }, data: { spec: { symbol: "INVALID" } },
  });
  expect(invalid.status()).toBe(422);
  await page.getByRole("link", { name: "New version" }).click();
  for (let i = 0; i < 4; i++) await advance(page);
  await page.getByLabel("Risk per trade (%)").fill("1");
  await advance(page);
  await page.getByLabel("Version notes").fill("Increase risk to 1%");
  await page.getByRole("button", { name: "Publish version" }).click();
  await expect(page.getByRole("heading", { name: "RSI reversal" })).toBeVisible();
  await expect(page.getByText("Current v2")).toBeVisible();
  await page.getByRole("button", { name: /Version 1/ }).click();
  await expect(page.getByRole("heading", { name: "Historical snapshot" })).toBeVisible();
  await expect(page.getByText(/0.5% balance risk/)).toBeVisible();
  await page.getByLabel("Left version").selectOption({ label: "Version 1" });
  await page.getByLabel("Right version").selectOption({ label: "Version 2" });
  await page.getByRole("button", { name: "Compare", exact: true }).click();
  await expect(page.locator(".diff-add").first()).toBeVisible();
  await page.getByRole("button", { name: "Edit details" }).click();
  await page.getByLabel("Name", { exact: true }).fill("RSI reversal updated");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect(page.getByRole("heading", { name: "RSI reversal updated" })).toBeVisible();

  const viewerContext = await browser.newContext();
  const viewer = await viewerContext.newPage();
  try {
    await register(viewer, `labviewer_${suffix}`);
    await viewer.getByRole("link", { name: "Settings" }).click();
    const viewerId = (await viewer.locator(".id-box code").textContent())!;
    const invitation = await page.request.post(`/api/gateway/repositories/${repoId}/invitations`, {
      headers: { Origin: origin }, data: { user_id: viewerId, role: "VIEWER" },
    });
    expect(invitation.status()).toBe(201);
    await viewer.getByRole("link", { name: "Invitations" }).click();
    await viewer.getByRole("button", { name: "Accept" }).click();
    await expect(viewer.getByText("No pending invitations")).toBeVisible();
    await viewer.goto(`/strategies/${strategyId}`);
    await expect(viewer.getByRole("heading", { name: "RSI reversal updated" })).toBeVisible();
    await expect(viewer.getByRole("link", { name: "New version" })).toHaveCount(0);
    await viewer.goto(`/strategies/${strategyId}/edit`);
    await expect(viewer.getByRole("alert").filter({ hasText: "cannot be edited" })).toBeVisible();
    const denied = await viewer.request.post(`/api/gateway/strategies/${strategyId}/versions`, {
      headers: { Origin: origin }, data: { spec: JSON.parse(original) },
    });
    expect(denied.status()).toBe(403);
  } finally { await viewerContext.close(); }
  await page.getByRole("button", { name: "Archive strategy" }).click();
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Strategy Lab" })).toBeVisible();
});

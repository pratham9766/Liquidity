import { test, expect, type Page } from "@playwright/test";

// Run only against an explicitly selected disposable backend.
test.skip(!process.env.LIQUIDITY_E2E_URL, "Set LIQUIDITY_E2E_URL for the isolated verification environment");
const password = "a sufficiently long test password";
const suffix = Date.now().toString(36);
const owner = { username: `owner_${suffix}`, email: `owner_${suffix}@example.com` };
const viewer = { username: `viewer_${suffix}`, email: `viewer_${suffix}@example.com` };

async function register(page: Page, account: typeof owner) {
  await page.goto("/register");
  await page.getByLabel("Username").fill(account.username);
  await page.getByLabel("Email address").fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByText(`Welcome back, ${account.username}.`)).toBeVisible();
}

test("real sessions, private repositories and viewer invitations", async ({ page, browser }) => {
  await page.goto("/overview");
  await expect(page).toHaveURL(/\/login$/);
  await register(page, owner);
  await expect(page.getByText("No repositories yet")).toBeVisible();
  expect(await page.evaluate(() => document.cookie)).not.toContain("liquidity_");
  expect((await page.request.post("/api/gateway/repositories", { data: { name: "Blocked" } })).status()).toBe(403);

  const viewerContext = await browser.newContext();
  const viewerPage = await viewerContext.newPage();
  try {
    await register(viewerPage, viewer);
    await viewerPage.getByRole("link", { name: "Settings" }).click();
    const viewerId = (await viewerPage.locator(".id-box code").textContent()) || "";
    expect(viewerId).toMatch(/^[\da-f-]{36}$/);

    await page.getByRole("button", { name: "New repository" }).click();
    await page.getByLabel("Repository name").fill("Private research");
    await page.getByLabel("Description").fill("Integration verification");
    await page.getByRole("button", { name: "Create repository", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Private research" })).toBeVisible();
    const repoUrl = page.url();
    await expect(page.locator(".detail-meta").getByText("owner", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Invite member" }).click();
    await page.getByLabel("User ID").fill(viewerId);
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByText("Invitation sent")).toBeVisible();

    await viewerPage.goto(repoUrl);
    await expect(viewerPage.getByRole("alert")).toBeVisible();
    await viewerPage.getByRole("link", { name: "Invitations" }).click();
    await viewerPage.getByRole("button", { name: "Accept" }).click();
    await expect(viewerPage.getByText("No pending invitations")).toBeVisible();
    await viewerPage.goto(repoUrl);
    await expect(viewerPage.getByRole("heading", { name: "Private research" })).toBeVisible();
    await expect(viewerPage.locator(".detail-meta").getByText("viewer", { exact: true })).toBeVisible();
    await expect(viewerPage.getByRole("button", { name: "Invite member" })).toHaveCount(0);

    // Force the gateway to rotate the refresh token during restoration.
    await page.context().clearCookies({ name: "liquidity_access" });
    await page.reload();
    await expect(page.getByRole("heading", { name: "Private research" })).toBeVisible();
    await page.getByRole("button", { name: new RegExp(owner.username) }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await page.goto("/repositories");
    await expect(page).toHaveURL(/\/login$/);
    await page.getByLabel("Email address").fill(owner.email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByText(`Welcome back, ${owner.username}.`)).toBeVisible();
  } finally { await viewerContext.close(); }
});

test("validation and recoverable API errors", async ({ page }) => {
  await page.goto("/register");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use at least 12 characters")).toBeVisible();
  await register(page, { username: `test_${suffix}`, email: `test_${suffix}@example.com` });
  await page.route("**/api/gateway/repositories?*", route => route.fulfill({
    status: 503, contentType: "application/json",
    body: JSON.stringify({ error: { message: "Service unavailable", field_errors: [] } }),
  }));
  await page.reload();
  await expect(page.getByRole("alert").first()).toContainText("Service unavailable");
  await page.unroute("**/api/gateway/repositories?*");
  await page.getByRole("button", { name: "Retry" }).first().click();
  await expect(page.getByText("No repositories yet")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Repositories", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Repositories" })).toBeVisible();
});

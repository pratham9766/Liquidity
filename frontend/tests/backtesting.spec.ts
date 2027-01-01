import { test, expect } from "@playwright/test";

test.skip(!process.env.LIQUIDITY_E2E_URL, "Use a disposable backend and set LIQUIDITY_E2E_URL");
const origin = process.env.LIQUIDITY_E2E_URL || "http://127.0.0.1:3001";
const headers = { Origin: origin };

// Deterministic synthetic candles are test fixtures only, never production market data.
test("upload, configure, execute and inspect a backtest", async ({ page }) => {
  const name = `runlab_${Date.now().toString(36)}`;
  await page.goto("/register");
  await page.getByLabel("Username").fill(name);
  await page.getByLabel("Email address").fill(`${name}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill("a sufficiently long test password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Research overview" })).toBeVisible();
  const repo = await page.request.post("/api/gateway/repositories", { headers, data: { name: "Backtest verification" } });
  expect(repo.status()).toBe(201);
  const repoId = (await repo.json()).id as string;
  const strategy = await page.request.post(`/api/gateway/repositories/${repoId}/strategies`, { headers, data: {
    name: "Test crossover", description: "Synthetic verification fixture", execution_type: "DSL",
    spec: { schema_version: "1.0", symbol: "EURUSD", timeframe: "M15", side: "long",
      entry: [{ operator: "crosses_above", left: { kind: "close" }, right: { kind: "constant", value: 1.1 } }],
      exit: [{ operator: "above", left: { kind: "ema", period: 2 }, right: { kind: "constant", value: 0 } }],
      risk: { risk_percent: 1, stop_pips: 10, reward_multiple: 2 } },
  } });
  expect(strategy.status()).toBe(201);
  const versionId = (await strategy.json()).version.id as string;
  await page.getByRole("link", { name: "Market Data" }).click();
  await page.getByRole("button", { name: "Upload CSV" }).click();
  const csv = "timestamp,open,high,low,close,volume\n" +
    "2026-01-01T00:00:00Z,1.0999,1.1000,1.0998,1.0999,10\n" +
    "2026-01-01T00:15:00Z,1.1000,1.1003,1.0999,1.1002,10\n" +
    "2026-01-01T00:30:00Z,1.1002,1.1030,1.1001,1.1025,10\n" +
    "2026-01-01T00:45:00Z,1.1025,1.1030,1.1020,1.1026,10\n";
  await page.getByLabel("CSV file").setInputFiles({ name: "test.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await page.getByRole("button", { name: "Upload and validate" }).click();
  await expect(page.getByRole("status")).toContainText("Dataset imported");
  await page.getByRole("button", { name: "View candles" }).click();
  await expect(page.getByRole("heading", { name: "OHLC candles" })).toBeVisible();
  await expect(page.getByText(/Showing 1–4 of 4/)).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await page.goto(`/backtests?version=${versionId}`);
  await page.getByLabel("Historical dataset").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Review run" }).click();
  await expect(page.getByRole("heading", { name: "Review assumptions" })).toBeVisible();
  await page.getByRole("button", { name: "Run backtest" }).click();
  await page.getByRole("link", { name: "View run" }).click();
  await expect(page.locator(".status")).toHaveText("completed", { timeout: 45000 });
  await expect(page.getByText("Profit factor", { exact: true })).toBeVisible();
  const runId = new URL(page.url()).pathname.split("/").at(-1)!;
  await page.route(`**/api/gateway/backtests/${runId}/candles?*`, route => route.fulfill({
    status: 503, contentType: "application/json", body: JSON.stringify({ error: { message: "Chart data temporarily unavailable", field_errors: [] } }),
  }));
  await page.getByRole("tab", { name: "candles" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Chart data temporarily unavailable" })).toBeVisible();
  await page.unroute(`**/api/gateway/backtests/${runId}/candles?*`);
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("heading", { name: "Candles and trade markers" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "ema:2" })).toBeVisible();
  await expect(page.getByText(/Showing 1–4 of 4 candles/)).toBeVisible();
  const candleResponse = await page.request.get(`/api/gateway/backtests/${new URL(page.url()).pathname.split("/").at(-1)}/candles?offset=0&limit=2000`);
  expect(candleResponse.status()).toBe(200);
  const candleData = await candleResponse.json();
  expect(candleData.items).toHaveLength(4);
  expect(candleData.items[0]).toMatchObject({ open: 1.0999, high: 1.1, low: 1.0998, close: 1.0999, volume: 10 });
  const [indicatorResponse, markerResponse, equityResponse, monthlyResponse, distributionResponse] = await Promise.all([
    page.request.get(`/api/gateway/backtests/${runId}/indicators?offset=0&limit=2000`),
    page.request.get(`/api/gateway/backtests/${runId}/markers?offset=0&limit=1000`),
    page.request.get(`/api/gateway/backtests/${runId}/series?offset=0&limit=2000`),
    page.request.get(`/api/gateway/backtests/${runId}/monthly`),
    page.request.get(`/api/gateway/backtests/${runId}/distribution?bins=10`),
  ]);
  expect([indicatorResponse.status(), markerResponse.status(), equityResponse.status(), monthlyResponse.status(), distributionResponse.status()])
    .toEqual([200, 200, 200, 200, 200]);
  const indicatorData = await indicatorResponse.json();
  expect(indicatorData.series[0].name).toBe("ema:2");
  expect(indicatorData.series[0].values.every((point: { time: number }) => candleData.items.some((candle: { time: number }) => candle.time === point.time))).toBeTruthy();
  const markerData = await markerResponse.json();
  expect(markerData.items).toHaveLength(2);
  expect(markerData.items.every((marker: { time: number }) => candleData.items.some((candle: { time: number }) => candle.time === marker.time))).toBeTruthy();
  const equityData = await equityResponse.json();
  expect(equityData.items[0]).toHaveProperty("equity");
  expect(equityData.items[0]).toHaveProperty("drawdown_amount");
  expect(equityData.items[0]).toHaveProperty("drawdown_pct");
  expect((await monthlyResponse.json()).length).toBeGreaterThan(0);
  expect((await distributionResponse.json()).reduce((sum: number, bin: { count: number }) => sum + bin.count, 0)).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  const chartBox = await page.getByLabel("Candles and trade markers").boundingBox();
  expect(chartBox).not.toBeNull();
  expect(chartBox!.width).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("tab", { name: "trades" }).click();
  await expect(page.getByRole("heading", { name: "Trade history" })).toBeVisible();
});

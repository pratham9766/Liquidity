import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  timeout: 90000,
  expect: { timeout: 20000 },
  workers: 1,
  use: {
    baseURL: process.env.LIQUIDITY_E2E_URL || "http://127.0.0.1:3001",
    channel: "chrome",
    headless: true,
    trace: "retain-on-failure",
  },
});

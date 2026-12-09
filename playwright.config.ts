import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL:
      process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:4175",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "npm run dev:test",
    url: "http://127.0.0.1:4175",
    reuseExistingServer: true,
    timeout: 120_000,
    env: {
      VERCEL: "1",
      VITE_DATA_MODE: "demo",
    },
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        channel: (process.env.PLAYWRIGHT_CHANNEL || undefined) as
          | "chrome"
          | "msedge"
          | undefined,
      },
    },
  ],
});


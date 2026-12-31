import { defineConfig } from "@playwright/test";
import { API_URL, AUTH_URL, WEB_URL } from "./ports.ts";

export default defineConfig({
  testDir: ".",
  globalSetup: "./global-setup.ts",
  // The first visit to each page also compiles it.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 3,
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: WEB_URL,
    // Uses an installed browser: msedge on Windows, or set PLAYWRIGHT_CHANNEL=chrome.
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "msedge",
    trace: "retain-on-failure",
    timezoneId: "Asia/Karachi",
    locale: "en-GB",
  },
  webServer: {
    command: "pnpm --filter @mschools/web exec next dev --port 3100",
    url: WEB_URL,
    timeout: 60_000,
    env: {
      NEXT_PUBLIC_API_URL: API_URL,
      SUPABASE_URL: AUTH_URL,
      SUPABASE_ANON_KEY: "sb_publishable_e2e",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});

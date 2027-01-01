import { defineConfig } from "@playwright/test";
import { API_URL, AUTH_URL, WEB_URL } from "./ports.ts";

export default defineConfig({
  testDir: ".",
  globalSetup: "./global-setup.ts",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 3,
  fullyParallel: true,
  // On GitHub, the reason of a failure also appears on the page of the run.
  reporter: process.env.GITHUB_ACTIONS ? [["list"], ["github"]] : "list",
  use: {
    baseURL: WEB_URL,
    // Uses an installed browser: msedge on Windows, or set PLAYWRIGHT_CHANNEL=chrome.
    channel: process.env.PLAYWRIGHT_CHANNEL ?? "msedge",
    trace: "retain-on-failure",
    timezoneId: "Asia/Karachi",
    locale: "en-GB",
  },
  webServer: {
    // A production build in its own folder, so `pnpm dev` and `pnpm build` are unaffected.
    command:
      "pnpm --filter @mschools/web exec next build && pnpm --filter @mschools/web exec next start --port 3100",
    url: WEB_URL,
    timeout: 180_000,
    env: {
      APP_URL: WEB_URL,
      NEXT_DIST_DIR: ".next/e2e",
      NEXT_PUBLIC_API_URL: API_URL,
      SUPABASE_URL: AUTH_URL,
      SUPABASE_ANON_KEY: "sb_publishable_e2e",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});

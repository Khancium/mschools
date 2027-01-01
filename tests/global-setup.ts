import { spawn } from "node:child_process";
import path from "node:path";
import { createTestDatabase, devIds } from "@mschools/database/testing";
import {
  ADMIN_EMAIL,
  PASSWORD,
  STUDENT_EMAIL,
  SUPER_ADMIN_EMAIL,
  TUTOR_EMAIL,
} from "./accounts.ts";
import { startSupabaseStub } from "./supabase-stub.ts";
import { API_PORT, API_URL, AUTH_URL, WEB_URL } from "./ports.ts";

/** Starts the real backend with a throwaway local database and a stand-in for Supabase. */
export default async function globalSetup() {
  const database = await createTestDatabase();
  const stopSupabase = await startSupabaseStub([
    { id: devIds.student, email: STUDENT_EMAIL, password: PASSWORD },
    { id: devIds.tutor, email: TUTOR_EMAIL, password: PASSWORD },
    { id: devIds.admin, email: ADMIN_EMAIL, password: PASSWORD },
    { id: devIds.superAdmin, email: SUPER_ADMIN_EMAIL, password: PASSWORD },
  ]);
  const backend = spawn(process.execPath, ["dist/server.js"], {
    cwd: path.resolve(import.meta.dirname, "../apps/backend"),
    stdio: "inherit",
    env: {
      ...process.env,
      API_HOST: "localhost",
      API_PORT: String(API_PORT),
      APP_URL: WEB_URL,
      DATABASE_URL: database.apiUrl,
      LOG_LEVEL: "error",
      // Tests never send anything to real services.
      RESEND_API_KEY: "",
      EMAIL_FROM: "",
      N8N_WEBHOOK_URL: "",
      N8N_WEBHOOK_SECRET: "",
      SENTRY_DSN: "",
      // All tests share one address.
      REQUESTS_PER_MINUTE: "100000",
      SUPABASE_URL: AUTH_URL,
      SUPABASE_SERVICE_ROLE_KEY: "sb_secret_e2e_stand_in",
    },
  });
  const stop = async () => {
    backend.kill();
    stopSupabase();
    await database.close();
  };

  for (let attempt = 0; attempt < 80; attempt += 1) {
    const ready = await fetch(`${API_URL}/api/v1/health/ready`).then(
      (response) => response.ok,
      () => false,
    );
    if (ready) return stop;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  await stop();
  throw new Error("The backend did not start");
}

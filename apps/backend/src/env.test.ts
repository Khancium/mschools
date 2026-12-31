import { expect, it } from "vitest";
import { loadEnv } from "./env.js";

const valid = {
  APP_URL: "http://localhost:3000/",
  DATABASE_URL: "postgres://user:pw@localhost:5432/db",
  SUPABASE_URL: "https://project.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "test-key-that-is-long-enough",
};

it("applies defaults, treats blanks as unset and normalises origins", () => {
  expect(loadEnv({ ...valid, API_PORT: "", NODE_ENV: "" })).toMatchObject({
    API_PORT: 4000,
    NODE_ENV: "development",
    APP_URL: "http://localhost:3000",
  });
});

it("names each invalid variable without printing its value", () => {
  const load = () => loadEnv({ ...valid, DATABASE_URL: "hunter2", SUPABASE_URL: "" });
  expect(load).toThrow(/DATABASE_URL/);
  expect(load).toThrow(/SUPABASE_URL/);
  expect(load).not.toThrow(/hunter2/);
});

it("needs a sender with the email key, and a secret with the webhook address", () => {
  const url = "https://n8n.example.com/webhook/mschools";
  expect(() => loadEnv({ ...valid, RESEND_API_KEY: "re_1234567890" })).toThrow(/EMAIL_FROM/);
  expect(() => loadEnv({ ...valid, N8N_WEBHOOK_URL: url })).toThrow(/N8N_WEBHOOK_SECRET/);
  expect(
    loadEnv({ ...valid, N8N_WEBHOOK_URL: url, N8N_WEBHOOK_SECRET: "a-long-enough-secret" }),
  ).toMatchObject({ N8N_WEBHOOK_URL: url });
});

it("leaves AI off without a key and has a default model", () => {
  const env = loadEnv({ ...valid, AI_PROVIDER_API_KEY: "", AI_MODEL: "" });
  expect(env.AI_PROVIDER_API_KEY).toBeUndefined();
  expect(env.AI_MODEL).toBe("claude-opus-5-6");
});

import { describe, expect, it } from "vitest";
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

describe("in production", () => {
  const production = {
    ...valid,
    NODE_ENV: "production",
    APP_URL: "https://mschools.example.com",
    DATABASE_URL: "postgres://mschools_api.ref:pw@db.example.com:5432/db",
  };

  it("accepts a safe configuration and the port of the host", () => {
    expect(loadEnv({ ...production, PORT: "8080" }).API_PORT).toBe(8080);
    expect(loadEnv({ ...production, PORT: "8080", API_PORT: "4000" }).API_PORT).toBe(4000);
  });

  it.each([
    ["APP_URL", "http://mschools.example.com"],
    ["SUPABASE_URL", "http://project.supabase.co"],
    ["DATABASE_URL", "postgres://postgres.ref:pw@db.example.com:5432/db"],
  ])("refuses an unsafe %s", (name, value) => {
    expect(() => loadEnv({ ...production, [name]: value })).toThrow(new RegExp(name));
    expect(() => loadEnv({ ...valid, [name]: value })).not.toThrow();
  });
});

import type { Database } from "@mschools/database";
import { expect, it, vi } from "vitest";
import { buildApp } from "../app.js";
import type { FileStorage } from "../services/file-storage.js";

const report = vi.fn();
const build = (changes: object = {}) =>
  buildApp({
    db: {} as Database,
    verifyToken: async () => {
      throw new Error("Broken");
    },
    deleteIdentity: async () => {},
    storage: {} as FileStorage,
    webOrigin: "http://localhost:3000",
    reporter: { report, close: async () => {} },
    ...changes,
  });
const get = (app: ReturnType<typeof build>, url: string, headers = {}) =>
  app.inject({ url: `/api/v1${url}`, headers });

it("adds security headers to every answer", async () => {
  const app = build();
  for (const url of ["/health", "/missing"]) {
    const { headers } = await get(app, url);
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["cache-control"]).toBe("no-store");
    expect(headers["content-security-policy"]).toContain("default-src 'none'");
  }
});

it("limits each address, but not health checks", async () => {
  const app = build({ requestsPerMinute: 2, trustedProxies: 1 });
  const from = (ip: string, url = "/auth/me") => get(app, url, { "x-forwarded-for": ip });
  expect((await from("1.1.1.1")).statusCode).toBe(401);
  expect((await from("1.1.1.1")).statusCode).toBe(401);
  const limited = await from("1.1.1.1");
  expect(limited.statusCode).toBe(429);
  expect(limited.json().error.code).toBe("RATE_LIMITED");
  expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
  // An address that the client adds itself does not help.
  expect((await from("9.9.9.9, 1.1.1.1")).statusCode).toBe(429);
  expect((await from("2.2.2.2")).statusCode).toBe(401);
  expect((await from("1.1.1.1", "/health")).statusCode).toBe(200);
});

it("ignores forwarded addresses without a trusted proxy", async () => {
  const app = build({ requestsPerMinute: 1 });
  await get(app, "/auth/me", { "x-forwarded-for": "1.1.1.1" });
  expect((await get(app, "/auth/me", { "x-forwarded-for": "2.2.2.2" })).statusCode).toBe(429);
});

it("reports unexpected errors by route, without the address", async () => {
  const response = await get(build(), "/bookings/123?search=secret", {
    authorization: "Bearer token",
  });
  expect(response.statusCode).toBe(500);
  expect(response.body).not.toContain("Broken");
  expect(report).toHaveBeenCalledOnce();
  expect(report.mock.calls[0]![1]).toMatchObject({ method: "GET", route: "/api/v1/bookings/:id" });
  expect(JSON.stringify(report.mock.calls[0]![1])).not.toContain("secret");
});

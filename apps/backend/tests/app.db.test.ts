import { randomUUID } from "node:crypto";
import { userRoles, users, rolePermissions } from "@mschools/database";
import { createTestDatabase, devIds, type TestDatabase } from "@mschools/database/testing";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, describe } from "vitest";
import { z } from "zod";
import { buildApp } from "../src/app.js";
import { currentAccount } from "../src/middleware/authenticate.js";
import {
  assertOwner,
  assertOwnerOrAdmin,
  requirePermission,
  requireRole,
} from "../src/middleware/authorize.js";
import { unauthenticated } from "../src/utils/errors.js";
import { createMemoryStorage } from "./support.js";

let database: TestDatabase;
let app: ReturnType<typeof buildApp>;
const webOrigin = "http://localhost:3000";

beforeAll(async () => {
  database = await createTestDatabase();
  app = buildApp({
    // The same restricted role that the backend uses in production.
    db: database.apiDb,
    // Real signatures are covered by the token verifier tests.
    verifyToken: async (token) => {
      if (token === "invalid") throw unauthenticated();
      return { userId: token, email: `${token}@example.com` };
    },
    deleteIdentity: async () => {},
    storage: createMemoryStorage().storage,
    webOrigin,
  });
  app.register(async (probe) => {
    const onRequest = probe.authenticate;
    const ok = async () => ({ ok: true });
    probe.get("/t/review", { onRequest: [onRequest, requirePermission("application.review")] }, ok);
    probe.get("/t/admins", { onRequest: [onRequest, requirePermission("admin.manage")] }, ok);
    probe.get("/t/tutor", { onRequest: [onRequest, requireRole("TUTOR")] }, ok);
    probe.get("/t/own/:id", { onRequest }, async (request) => {
      assertOwner(currentAccount(request), (request.params as { id: string }).id);
      return ok();
    });
    probe.get("/t/record/:id", { onRequest }, async (request) => {
      assertOwnerOrAdmin(currentAccount(request), (request.params as { id: string }).id);
      return ok();
    });
    probe.post("/t/body", { schema: { body: z.object({ count: z.number() }) } }, ok);
    probe.get("/t/crash", async () => {
      throw new Error("secret internals");
    });
    probe.get("/t/conflict", async () => {
      await database.db.insert(users).values({ id: devIds.student, email: "x@example.com" });
    });
  });
  await app.ready();
}, 60_000);

afterAll(async () => {
  await app?.close();
  await database?.close();
});

const get = (url: string, userId?: string) =>
  app.inject({ url, headers: userId ? { authorization: `Bearer ${userId}` } : {} });

describe("service endpoints", () => {
  it.each(["/api/v1/health", "/api/v1/health/ready"])("serves %s", async (url) => {
    const response = await get(url);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ data: { status: "ok" } });
  });

  it("describes the API", async () => {
    const document = (await get("/api/v1/openapi.json")).json();
    expect(document.paths["/api/v1/auth/me"].get.security).toEqual([{ bearerAuth: [] }]);
  });

  it("allows only the web application's origin", async () => {
    const response = await app.inject({
      method: "OPTIONS",
      url: "/api/v1/auth/me",
      headers: { origin: "https://evil.example", "access-control-request-method": "GET" },
    });
    expect(response.headers["access-control-allow-origin"]).toBe(webOrigin);
  });
});

describe("authentication", () => {
  it("returns the account with its roles and permissions", async () => {
    const response = await get("/api/v1/auth/me", devIds.tutor);
    expect(response.statusCode).toBe(200);
    const { data } = response.json();
    expect(data).toMatchObject({
      id: devIds.tutor,
      email: "sample.tutor@example.com",
      roles: ["USER", "TUTOR"],
    });
    expect(data.permissions).toContain("service.manage");
    expect(data.permissions).not.toContain("application.review");
    expect(data).not.toHaveProperty("status");
  });

  it.each([
    ["no header", {}],
    ["another scheme", { authorization: `Basic ${devIds.admin}` }],
    ["an invalid token", { authorization: "Bearer invalid" }],
  ])("rejects %s", async (_name, headers) => {
    const response = await app.inject({ url: "/api/v1/auth/me", headers });
    expect(response.statusCode).toBe(401);
    expect(response.json().error.code).toBe("UNAUTHENTICATED");
  });

  it("rejects an identity without an account", async () => {
    const response = await get("/api/v1/auth/me", randomUUID());
    expect(response.statusCode).toBe(403);
    expect(response.json().error.code).toBe("ACCOUNT_NOT_REGISTERED");
  });

  it("applies suspension and role removal immediately", async () => {
    const id = randomUUID();
    await database.db.insert(users).values({ id, email: `${id}@example.com` });
    await database.db.insert(userRoles).values({ userId: id, role: "TUTOR" });
    expect((await get("/t/tutor", id)).statusCode).toBe(200);

    await database.db.delete(userRoles).where(eq(userRoles.userId, id));
    expect((await get("/t/tutor", id)).statusCode).toBe(403);

    await database.db.update(users).set({ status: "SUSPENDED" }).where(eq(users.id, id));
    expect((await get("/api/v1/auth/me", id)).json().error.code).toBe("ACCOUNT_INACTIVE");
  });
});

describe("authorization", () => {
  it.each([
    ["/t/review", { student: 403, tutor: 403, admin: 200, superAdmin: 200 }],
    ["/t/admins", { student: 403, tutor: 403, admin: 403, superAdmin: 200 }],
    ["/t/tutor", { student: 403, tutor: 200, admin: 403, superAdmin: 403 }],
    [`/t/own/${devIds.student}`, { student: 200, tutor: 404, admin: 404, superAdmin: 404 }],
    [`/t/record/${devIds.student}`, { student: 200, tutor: 404, admin: 200, superAdmin: 200 }],
  ])("%s", async (url, expected) => {
    for (const [name, status] of Object.entries(expected)) {
      const response = await get(url, devIds[name as keyof typeof expected]);
      expect({ name, status: response.statusCode }).toEqual({ name, status });
    }
  });

  it("ignores a superadmin permission mapped to a lower role", async () => {
    const mapping = { role: "ADMIN" as const, permissionKey: "admin.manage" };
    await database.db.insert(rolePermissions).values(mapping);
    try {
      expect((await get("/t/admins", devIds.admin)).statusCode).toBe(403);
    } finally {
      await database.db
        .delete(rolePermissions)
        .where(
          and(eq(rolePermissions.role, "ADMIN"), eq(rolePermissions.permissionKey, "admin.manage")),
        );
    }
  });
});

describe("errors", () => {
  it("reports invalid input by field", async () => {
    const response = await app.inject({ method: "POST", url: "/t/body", payload: { count: "x" } });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatchObject({
      code: "VALIDATION_ERROR",
      details: [{ location: "body", path: "/count" }],
    });
  });

  it("reports malformed JSON as a client error", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/t/body",
      headers: { "content-type": "application/json" },
      payload: "{",
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("BAD_REQUEST");
  });

  it("turns a database conflict into 409", async () => {
    const response = await get("/t/conflict");
    expect(response.statusCode).toBe(409);
    expect(response.json().error.code).toBe("CONFLICT");
  });

  it("hides internal details", async () => {
    const response = await get("/t/crash");
    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain("secret internals");
  });

  it("uses the same format for unknown endpoints", async () => {
    const response = await get("/api/v1/nope");
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("NOT_FOUND");
  });
});

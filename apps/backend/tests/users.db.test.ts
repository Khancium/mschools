import { randomUUID } from "node:crypto";
import type { Role } from "@mschools/constants";
import {
  auditLogs,
  bookingReservations,
  bookings,
  tutorApplicationNotes,
  tutorApplications,
  tutorProfiles,
  tutorServices,
  userProfiles,
  userRoles,
  users,
} from "@mschools/database";
import { createTestDatabase, devIds, type TestDatabase } from "@mschools/database/testing";
import { and, eq } from "drizzle-orm";
import type { InjectOptions } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { createMemoryStorage } from "./support.js";

let database: TestDatabase;
let app: ReturnType<typeof buildApp>;
const deleteIdentity = vi.fn(async (_userId: string) => {});

beforeAll(async () => {
  database = await createTestDatabase();
  app = buildApp({
    db: database.apiDb,
    verifyToken: async (token) => ({ userId: token, email: `${token}@example.com` }),
    deleteIdentity,
    storage: createMemoryStorage().storage,
    webOrigin: "http://localhost:3000",
  });
  await app.ready();
}, 60_000);

afterAll(async () => {
  await app?.close();
  await database?.close();
});

beforeEach(() => {
  deleteIdentity.mockReset().mockResolvedValue(undefined);
});

async function call(
  userId: string,
  method: NonNullable<InjectOptions["method"]>,
  path: string,
  payload?: object,
) {
  const response = await app.inject({
    method,
    url: `/api/v1${path}`,
    headers: { authorization: `Bearer ${userId}` },
    ...(payload && { payload }),
  });
  const body = response.body ? response.json() : undefined;
  return { status: response.statusCode, body, code: body?.error?.code };
}

const details = {
  fullName: "New Person",
  countryCode: "PK",
  preferredLanguage: "ur",
  timeZone: "Asia/Karachi",
};

async function createUser(...extraRoles: Role[]) {
  const id = randomUUID();
  expect((await call(id, "POST", "/auth/register", details)).status).toBe(201);
  for (const role of extraRoles) await database.db.insert(userRoles).values({ userId: id, role });
  return id;
}

const audits = (resourceId: string) =>
  database.db.select().from(auditLogs).where(eq(auditLogs.resourceId, resourceId));

describe("registration", () => {
  it("creates an ordinary account with the email from the token", async () => {
    const id = randomUUID();
    const { status, body } = await call(id, "POST", "/auth/register", details);
    expect(status).toBe(201);
    expect(body.data).toMatchObject({ id, email: `${id}@example.com`, roles: ["USER"] });
    expect((await call(id, "GET", "/profiles/me")).body.data).toEqual({
      ...details,
      avatarUrl: null,
      city: null,
      phone: null,
    });
  });

  it("rejects a second registration", async () => {
    const id = await createUser();
    expect(await call(id, "POST", "/auth/register", details)).toMatchObject({
      status: 409,
      code: "ALREADY_REGISTERED",
    });
  });

  it.each([
    ["a role", { role: "ADMIN" }],
    ["another email", { email: "victim@example.com" }],
    ["an unknown country", { countryCode: "XX" }],
    ["an unknown language", { preferredLanguage: "xx" }],
    ["an invalid time zone", { timeZone: "Mars/Olympus" }],
    ["a blank name", { fullName: "  " }],
  ])("rejects %s", async (_name, change) => {
    const id = randomUUID();
    const result = await call(id, "POST", "/auth/register", { ...details, ...change });
    expect(result).toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
    expect(await database.db.$count(users, eq(users.id, id))).toBe(0);
  });

  it("requires a token", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: details,
    });
    expect(response.statusCode).toBe(401);
  });
});

describe("own profile", () => {
  it("changes only the given fields of the caller", async () => {
    const [id, other] = [await createUser(), await createUser()];
    const change = { city: "Lahore", phone: "+92 300 1234567" };
    const { status, body } = await call(id, "PATCH", "/profiles/me", change);
    expect(status).toBe(200);
    expect(body.data).toEqual({ ...details, ...change, avatarUrl: null });
    expect((await call(other, "GET", "/profiles/me")).body.data.city).toBeNull();
  });

  it.each([{}, { userId: devIds.admin }, { fullName: "" }, { phone: "call me" }])(
    "rejects %j",
    async (change) => {
      const id = await createUser();
      expect((await call(id, "PATCH", "/profiles/me", change)).status).toBe(400);
    },
  );

  it("counts only the welcome notification for a new user", async () => {
    const id = await createUser();
    expect((await call(id, "GET", "/users/me/overview")).body.data).toEqual({
      upcomingBookings: 0,
      activeEnrollments: 0,
      unreadNotifications: 1,
    });
  });
});

describe("user administration", () => {
  it.each([
    ["GET", "/admin/users"],
    ["GET", `/admin/users/${devIds.student}`],
    ["POST", `/admin/users/${devIds.student}/suspend`],
    ["POST", `/admin/users/${devIds.student}/reactivate`],
    ["PUT", `/superadmin/users/${devIds.student}/roles/ADMIN`],
    ["DELETE", `/superadmin/users/${devIds.admin}/roles/ADMIN`],
  ] as const)("denies users and tutors: %s %s", async (method, path) => {
    for (const id of [devIds.student, devIds.tutor]) {
      expect((await call(id, method, path, { reason: "test" })).status).toBe(403);
    }
  });

  it("filters, searches and pages", async () => {
    const list = async (query: string) =>
      (await call(devIds.admin, "GET", `/admin/users?${query}`)).body;
    expect((await list("role=TUTOR")).data.map((user: { id: string }) => user.id)).toEqual([
      devIds.tutor,
    ]);
    expect((await list("search=SAMPLE.STU")).data).toMatchObject([
      { id: devIds.student, roles: ["USER"], fullName: "Sample Student" },
    ]);
    // A wildcard is searched for literally.
    expect((await list("search=%25")).data).toEqual([]);
    const page = await list("search=sample&pageSize=3&page=2");
    expect(page.meta).toEqual({ page: 2, pageSize: 3, total: 4 });
    expect(page.data).toHaveLength(1);
  });

  it("suspends and reactivates an ordinary user, with an audit trail", async () => {
    const id = await createUser();
    const reason = "Repeated abuse";
    const suspended = await call(devIds.admin, "POST", `/admin/users/${id}/suspend`, { reason });
    expect(suspended.body.data).toMatchObject({ status: "SUSPENDED", suspendedReason: reason });
    expect((await call(id, "GET", "/profiles/me")).code).toBe("ACCOUNT_INACTIVE");
    expect((await call(devIds.admin, "POST", `/admin/users/${id}/suspend`, { reason })).code).toBe(
      "INVALID_STATUS",
    );

    await call(devIds.admin, "POST", `/admin/users/${id}/reactivate`);
    expect((await call(id, "GET", "/profiles/me")).status).toBe(200);
    expect((await audits(id)).map(({ action, actorId }) => [action, actorId])).toEqual([
      ["account.suspend", devIds.admin],
      ["account.reactivate", devIds.admin],
    ]);
  });

  it("does not let an admin act on administrators or themselves", async () => {
    const otherAdmin = await createUser("ADMIN");
    for (const id of [otherAdmin, devIds.superAdmin, devIds.admin]) {
      const result = await call(devIds.admin, "POST", `/admin/users/${id}/suspend`, {
        reason: "takeover",
      });
      expect(result.status).toBe(403);
    }
  });

  it("does not let an admin change roles", async () => {
    const id = await createUser();
    for (const role of ["ADMIN", "SUPER_ADMIN"]) {
      const path = `/superadmin/users/${id}/roles/${role}`;
      expect((await call(devIds.admin, "PUT", path)).status).toBe(403);
      expect((await call(devIds.admin, "DELETE", path)).status).toBe(403);
    }
  });

  it("reports an unknown user", async () => {
    expect((await call(devIds.admin, "GET", `/admin/users/${randomUUID()}`)).status).toBe(404);
  });
});

describe("role management", () => {
  const rolePath = (id: string, role: string) => `/superadmin/users/${id}/roles/${role}`;

  it("lets a superadmin grant and revoke, and records it once", async () => {
    const id = await createUser();
    const granted = await call(devIds.superAdmin, "PUT", rolePath(id, "ADMIN"));
    expect(granted.body.data.roles).toEqual(["USER", "ADMIN"]);
    await call(devIds.superAdmin, "PUT", rolePath(id, "ADMIN"));
    expect((await call(id, "GET", "/admin/users")).status).toBe(200);

    await call(devIds.superAdmin, "DELETE", rolePath(id, "ADMIN"));
    expect((await call(id, "GET", "/admin/users")).status).toBe(403);
    expect(await audits(id)).toMatchObject([
      { action: "role.grant", isSensitive: true, metadata: { role: "ADMIN" } },
      { action: "role.revoke", isSensitive: true },
    ]);
  });

  it("never grants TUTOR or changes the caller's own roles", async () => {
    const id = await createUser();
    expect((await call(devIds.superAdmin, "PUT", rolePath(id, "TUTOR"))).status).toBe(400);
    const own = rolePath(devIds.superAdmin, "SUPER_ADMIN");
    expect((await call(devIds.superAdmin, "DELETE", own)).status).toBe(403);
  });

  it("keeps one superadmin when two demote each other at once", async () => {
    const [a, b] = [await createUser("SUPER_ADMIN"), await createUser("SUPER_ADMIN")];
    const results = await Promise.all([
      call(a, "DELETE", rolePath(b, "SUPER_ADMIN")),
      call(b, "DELETE", rolePath(a, "SUPER_ADMIN")),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 403]);
  });
});

describe("account deletion", () => {
  it("erases personal data, keeps the anonymous row and frees the email", async () => {
    const id = await createUser("TUTOR");
    const [application] = await database.db
      .insert(tutorApplications)
      .values({
        userId: id,
        status: "APPROVED",
        fullName: "New Person",
        dateOfBirth: "1990-01-01",
        biography: "Private",
        submittedAt: new Date(),
        decidedAt: new Date(),
        decidedBy: devIds.admin,
        decisionReason: "Good",
      })
      .returning();
    const applicationId = application!.id;
    await database.db
      .insert(tutorApplicationNotes)
      .values({ applicationId, authorId: devIds.admin, body: "Private note" });
    await database.db
      .insert(tutorProfiles)
      .values({ userId: id, applicationId, slug: "new-person", timeZone: "UTC" });

    expect((await call(id, "DELETE", "/users/me")).status).toBe(204);

    expect(deleteIdentity).toHaveBeenCalledExactlyOnceWith(id);
    const rows = await database.db
      .select()
      .from(users)
      .innerJoin(userProfiles, eq(userProfiles.userId, users.id))
      .innerJoin(tutorApplications, eq(tutorApplications.userId, users.id))
      .innerJoin(tutorProfiles, eq(tutorProfiles.userId, users.id))
      .where(eq(users.id, id));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.users).toMatchObject({ email: null, status: "DEACTIVATED" });
    expect(rows[0]!.tutor_applications).toMatchObject({ dateOfBirth: null, biography: null });
    expect(JSON.stringify(rows)).not.toMatch(
      /New Person|new-person|Private|1990|example\.com|Good/,
    );
    expect(await database.db.$count(userRoles, eq(userRoles.userId, id))).toBe(0);
    expect(
      await database.db.$count(
        tutorApplicationNotes,
        eq(tutorApplicationNotes.applicationId, applicationId),
      ),
    ).toBe(0);
    expect(await audits(id)).toMatchObject([{ action: "account.delete" }]);
    expect((await call(id, "GET", "/auth/me")).code).toBe("ACCOUNT_INACTIVE");
  });

  it("withdraws an open application", async () => {
    const id = await createUser();
    await database.db.insert(tutorApplications).values({ userId: id, fullName: "New Person" });
    expect((await call(id, "DELETE", "/users/me")).status).toBe(204);
    const [row] = await database.db
      .select()
      .from(tutorApplications)
      .where(eq(tutorApplications.userId, id));
    expect(row).toMatchObject({ status: "WITHDRAWN", fullName: null });
  });

  it("changes nothing if the sign-in identity cannot be deleted", async () => {
    const id = await createUser();
    deleteIdentity.mockRejectedValue(new Error("offline"));
    expect((await call(id, "DELETE", "/users/me")).status).toBe(500);
    expect((await call(id, "GET", "/profiles/me")).body.data.fullName).toBe(details.fullName);
  });

  it("refuses administrators", async () => {
    expect((await call(devIds.superAdmin, "DELETE", "/users/me")).code).toBe("ADMIN_ROLE_HELD");
    expect(deleteIdentity).not.toHaveBeenCalled();
  });

  it("refuses while a lesson is upcoming, for the student and the tutor", async () => {
    const id = await createUser();
    const startsAt = new Date(Date.now() + 86_400_000);
    const endsAt = new Date(startsAt.getTime() + 3_600_000);
    await database.db.transaction(async (tx) => {
      const [service] = await tx
        .select()
        .from(tutorServices)
        .where(and(eq(tutorServices.id, devIds.service)));
      const [booking] = await tx
        .insert(bookings)
        .values({
          studentId: id,
          tutorId: devIds.tutor,
          serviceId: devIds.service,
          serviceDurationId: devIds.duration,
          status: "CONFIRMED",
          startsAt,
          endsAt,
          studentTimeZone: "UTC",
          serviceTitle: service!.title,
          durationMinutes: 60,
          currency: "USD",
          basePriceMinor: 2000,
          markupBps: 1500,
          markupMinor: 300,
          studentPriceMinor: 2300,
        })
        .returning();
      await tx.insert(bookingReservations).values({
        bookingId: booking!.id,
        tutorId: devIds.tutor,
        period: `[${startsAt.toISOString()},${endsAt.toISOString()})`,
      });
    });
    expect((await call(id, "GET", "/users/me/overview")).body.data.upcomingBookings).toBe(1);
    for (const user of [id, devIds.tutor]) {
      expect((await call(user, "DELETE", "/users/me")).code).toBe("UPCOMING_BOOKINGS");
    }
  });
});

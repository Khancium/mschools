import { randomUUID } from "node:crypto";
import {
  auditLogs,
  notificationDeliveries,
  notifications,
  specializations,
  tutorApplicationEvents,
  tutorApplications,
  tutorDocuments,
  tutorLanguages,
  tutorProfiles,
  tutorQualifications,
  tutorSpecializations,
  userRoles,
  users,
} from "@mschools/database";
import { createTestDatabase, devIds, type TestDatabase } from "@mschools/database/testing";
import type { ApplicationReview, TutorApplication } from "@mschools/types";
import { eq, sql } from "drizzle-orm";
import type { InjectOptions } from "fastify";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { createMemoryStorage } from "./support.js";

const { files, storage } = createMemoryStorage();
const { admin, superAdmin, student } = devIds;
const PDF = Buffer.from("%PDF-1.7 test");
const PNG = Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), Buffer.from("data")]);

let database: TestDatabase;
let app: ReturnType<typeof buildApp>;
let content: object;

beforeAll(async () => {
  database = await createTestDatabase();
  app = buildApp({
    db: database.apiDb,
    verifyToken: async (token) => ({ userId: token, email: `${token}@example.com` }),
    deleteIdentity: async () => {},
    storage,
    webOrigin: "http://localhost:3000",
  });
  await app.ready();
  const [specialization] = await database.db.select().from(specializations).limit(1);
  content = {
    fullName: "Zoë Applicant",
    dateOfBirth: "1990-02-03",
    countryCode: "PK",
    city: "Lahore",
    phone: "+92 300 1234567",
    teaching: {
      languagesTaught: [{ code: "ur", dialects: ["Dakhini"] }],
      languagesSpoken: [
        { code: "ur", level: "NATIVE" },
        { code: "en", level: "FLUENT" },
      ],
      specializationIds: [specialization!.id],
      studentGroups: ["ADULTS"],
      experienceYears: 7,
      methodology: "Conversation first, then grammar.",
    },
    education: [
      {
        type: "DEGREE",
        title: "MA Linguistics",
        institution: "University of the Punjab",
        startedOn: "2010-09-01",
        completedOn: "2012-06-01",
      },
    ],
    preferences: { teachingFormat: "INDIVIDUAL", lessonDurations: [60], availability: "Evenings" },
    biography: "I have taught Urdu and English to adults for seven years, online and in person.",
  };
}, 60_000);

afterAll(async () => {
  await app?.close();
  await database?.close();
});

async function call<T = TutorApplication>(
  userId: string,
  method: NonNullable<InjectOptions["method"]>,
  path: string,
  payload?: object | Buffer,
  contentType?: string,
) {
  const response = await app.inject({
    method,
    url: `/api/v1${path}`,
    headers: {
      authorization: `Bearer ${userId}`,
      ...(contentType && { "content-type": contentType }),
    },
    ...(payload && { payload }),
  });
  const body = response.body ? response.json() : undefined;
  return {
    status: response.statusCode,
    data: body?.data as T,
    body,
    code: body?.error?.code as string | undefined,
    paths: body?.error?.details?.map((detail: { path: string }) => detail.path) as string[],
  };
}

async function createUser() {
  const id = randomUUID();
  const registered = await call(id, "POST", "/auth/register", {
    fullName: "Zoe",
    countryCode: "PK",
    preferredLanguage: "ur",
    timeZone: "Asia/Karachi",
  });
  expect(registered.status).toBe(201);
  return id;
}

const upload = (
  userId: string,
  id: string,
  { type = "CV", file = PDF, mime = "application/pdf", filename = "my cv.pdf" } = {},
) =>
  call(
    userId,
    "POST",
    `/applications/${id}/documents?type=${type}&filename=${encodeURIComponent(filename)}`,
    file,
    mime,
  );

async function draft() {
  const userId = await createUser();
  const { data, status } = await call(userId, "POST", "/applications");
  expect(status).toBe(201);
  return { userId, id: data.id };
}

async function submitted() {
  const application = await draft();
  const { userId, id } = application;
  expect((await call(userId, "PATCH", `/applications/${id}`, content)).status).toBe(200);
  expect((await upload(userId, id)).status).toBe(200);
  expect((await call(userId, "POST", `/applications/${id}/submit`)).data.status).toBe("PENDING");
  return application;
}

const review = (id: string, action: string, text?: string, reviewer = admin) =>
  call<ApplicationReview>(
    reviewer,
    "POST",
    `/admin/applications/${id}/${action}`,
    text === undefined ? undefined : { text },
  );

async function underReview() {
  const application = await submitted();
  expect((await review(application.id, "start-review")).data.status).toBe("UNDER_REVIEW");
  return application;
}

describe("drafts", () => {
  it("starts from the profile and saves unfinished content", async () => {
    const { userId, id } = await draft();
    const saved = await call(userId, "PATCH", `/applications/${id}`, { city: "Multan" });
    expect(saved.data).toMatchObject({ fullName: "Zoe", city: "Multan", dateOfBirth: null });
    expect((await call(userId, "GET", "/applications/me")).data).toEqual(saved.data);
  });

  it("allows one open application, and none for tutors and administrators", async () => {
    const { userId } = await draft();
    expect((await call(userId, "POST", "/applications")).code).toBe("APPLICATION_OPEN");
    for (const id of [devIds.tutor, admin, superAdmin]) {
      expect((await call(id, "POST", "/applications")).status).toBe(403);
    }
  });

  it("lists everything that is missing on submission, including the date of birth", async () => {
    const { userId, id } = await draft();
    const result = await call(userId, "POST", `/applications/${id}/submit`);
    expect(result.status).toBe(400);
    expect(result.paths).toEqual(
      expect.arrayContaining([
        "/dateOfBirth",
        "/city",
        "/teaching/languagesTaught",
        "/education",
        "/preferences/teachingFormat",
        "/biography",
      ]),
    );
  });

  it("refuses applicants under 18", async () => {
    const { userId, id } = await draft();
    const year = new Date().getUTCFullYear() - 17;
    await call(userId, "PATCH", `/applications/${id}`, {
      ...content,
      dateOfBirth: `${year}-01-01`,
    });
    const result = await call(userId, "POST", `/applications/${id}/submit`);
    expect(result.status).toBe(400);
    expect(result.paths).toEqual(["/dateOfBirth"]);
  });

  it("requires a CV", async () => {
    const { userId, id } = await draft();
    await call(userId, "PATCH", `/applications/${id}`, content);
    await upload(userId, id, { type: "QUALIFICATION" });
    expect((await call(userId, "POST", `/applications/${id}/submit`)).paths).toEqual([
      "/documents",
    ]);
  });

  it.each([{ status: "APPROVED" }, { userId: student }, { dateOfBirth: "yesterday" }])(
    "refuses to save %j",
    async (change) => {
      const { userId, id } = await draft();
      expect((await call(userId, "PATCH", `/applications/${id}`, change)).status).toBe(400);
    },
  );

  it("cannot be changed after submission", async () => {
    const { userId, id } = await submitted();
    expect((await call(userId, "PATCH", `/applications/${id}`, { city: "X" })).code).toBe(
      "INVALID_STATUS",
    );
    expect((await upload(userId, id)).code).toBe("INVALID_STATUS");
  });

  it("is invisible to other users and to reviewers", async () => {
    const { userId, id } = await draft();
    const document = (await upload(userId, id)).data.documents[0]!;
    expect((await call(student, "PATCH", `/applications/${id}`, { city: "X" })).status).toBe(404);
    expect((await call(admin, "GET", `/admin/applications/${id}`)).status).toBe(404);
    expect((await call(admin, "POST", `/applications/documents/${document.id}/link`)).status).toBe(
      404,
    );
    // Withdrawing an unsubmitted draft does not reveal it either.
    await call(userId, "POST", `/applications/${id}/withdraw`);
    expect((await call(admin, "GET", `/admin/applications/${id}`)).status).toBe(404);
  });
});

describe("documents", () => {
  it("stores the file privately and links to it for one minute", async () => {
    const { userId, id } = await draft();
    const { data } = await upload(userId, id, { filename: "../../é cv.pdf" });
    const [document] = data.documents;
    expect(document).toMatchObject({ type: "CV", filename: "../../é cv.pdf", sizeBytes: 13 });
    const [path] = [...files.keys()].filter((key) => key.includes(id));
    expect(path).toMatch(new RegExp(`^tutor-documents/${id}/[0-9a-f-]{36}\\.pdf$`));

    const link = await call<{ url: string }>(
      userId,
      "POST",
      `/applications/documents/${document!.id}/link`,
    );
    expect(link.data).toMatchObject({ expiresInSeconds: 60 });
    expect(link.data.url).toContain("expires=60");
  });

  it.each([
    ["a disguised file", { file: Buffer.from("MZ program") }],
    ["another real type", { file: PNG }],
    ["an unsupported type", { mime: "text/html", file: Buffer.from("<script>") }],
  ])("rejects %s", async (_name, options) => {
    const { userId, id } = await draft();
    expect((await upload(userId, id, options)).status).toBeOneOf([400, 415]);
    expect([...files.keys()].some((key) => key.includes(id))).toBe(false);
  });

  it("rejects a file over 10 MB", async () => {
    const { userId, id } = await draft();
    const file = Buffer.concat([PDF, Buffer.alloc(10 * 1024 * 1024)]);
    expect((await upload(userId, id, { file })).status).toBe(413);
  });

  it("allows ten documents and deletes removed files", async () => {
    const { userId, id } = await draft();
    let documents: TutorApplication["documents"] = [];
    for (let count = 0; count < 10; count += 1) {
      documents = (await upload(userId, id)).data.documents;
    }
    expect((await upload(userId, id)).code).toBe("TOO_MANY_DOCUMENTS");
    const removed = await call(
      userId,
      "DELETE",
      `/applications/${id}/documents/${documents[0]!.id}`,
    );
    expect(removed.data.documents).toHaveLength(9);
    expect([...files.keys()].filter((key) => key.includes(id))).toHaveLength(9);
  });

  it("lets reviewers open submitted documents, with an audit entry, and nobody else", async () => {
    const { userId, id } = await submitted();
    const { documents } = (await call(userId, "GET", "/applications/me")).data;
    const path = `/applications/documents/${documents[0]!.id}/link`;
    for (const outsider of [student, devIds.tutor]) {
      expect((await call(outsider, "POST", path)).status).toBe(404);
    }
    const entries = () =>
      database.db.select().from(auditLogs).where(eq(auditLogs.resourceId, documents[0]!.id));
    expect((await call(userId, "POST", path)).status).toBe(200);
    expect(await entries()).toHaveLength(0);
    expect((await call(admin, "POST", path)).status).toBe(200);
    expect(await entries()).toMatchObject([
      {
        action: "application.document.open",
        actorId: admin,
        isSensitive: true,
        metadata: { applicationId: id },
      },
    ]);
  });
});

describe("review", () => {
  it.each(["start-review", "notes", "request-info", "approve", "reject"])(
    "denies %s to users and tutors",
    async (action) => {
      const { userId, id } = await submitted();
      for (const outsider of [userId, student, devIds.tutor]) {
        expect((await review(id, action, "text", outsider)).status).toBe(403);
      }
    },
  );

  it("lists submitted applications by status and name", async () => {
    const { id } = await submitted();
    const list = await call<{ id: string; status: string }[]>(
      admin,
      "GET",
      "/admin/applications?status=PENDING&search=zo%C3%AB&pageSize=100",
    );
    expect(list.data.map((item) => item.id)).toContain(id);
    expect(new Set(list.data.map((item) => item.status))).toEqual(new Set(["PENDING"]));
    expect((await call(admin, "GET", "/admin/applications?status=DRAFT")).status).toBe(400);
  });

  it("never shows internal notes to the applicant", async () => {
    const { userId, id } = await underReview();
    const noted = await review(id, "notes", "Call the previous employer");
    expect(noted.data.notes).toMatchObject([
      { body: "Call the previous employer", authorName: "Sample Admin" },
    ]);
    const own = await call(userId, "GET", "/applications/me");
    expect(JSON.stringify(own.body)).not.toContain("previous employer");
  });

  it("asks a question, accepts an answer with a file, and stays under review", async () => {
    const { userId, id } = await underReview();
    await review(id, "request-info", "Please send your certificate");
    expect((await review(id, "request-info", "Another question")).code).toBe("REQUEST_OPEN");
    const own = await call(userId, "GET", "/applications/me");
    expect(own.data).toMatchObject({
      status: "UNDER_REVIEW",
      infoRequests: [{ message: "Please send your certificate", respondedAt: null }],
    });

    expect((await upload(userId, id, { type: "QUALIFICATION" })).status).toBe(200);
    const path = `/applications/${id}/info-response`;
    const answered = await call(userId, "POST", path, { text: "Attached" });
    expect(answered.data.infoRequests[0]).toMatchObject({ response: "Attached" });
    expect((await call(userId, "POST", path, { text: "Again" })).code).toBe("NO_OPEN_REQUEST");
    expect((await upload(userId, id)).code).toBe("INVALID_STATUS");
  });

  it("cannot be decided before the review starts, or twice", async () => {
    const { id } = await submitted();
    expect((await review(id, "approve")).code).toBe("INVALID_STATUS");
    await review(id, "start-review");
    const results = await Promise.all([
      review(id, "approve"),
      review(id, "reject", "Too late", superAdmin),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
  });

  it("does not let an administrator review their own application", async () => {
    const { userId, id } = await underReview();
    await database.db.insert(userRoles).values({ userId, role: "ADMIN" });
    expect((await review(id, "approve", undefined, userId)).status).toBe(403);
    expect((await review(id, "notes", "Looks great", userId)).status).toBe(403);
  });
});

describe("approval", () => {
  it("creates the tutor profile, grants TUTOR and records the decision", async () => {
    const { userId, id } = await underReview();
    const approved = await review(id, "approve");
    expect(approved.data.status).toBe("APPROVED");
    expect(approved.data.events.map((event) => event.toStatus)).toEqual([
      "PENDING",
      "UNDER_REVIEW",
      "APPROVED",
    ]);

    const me = await call<{ roles: string[]; permissions: string[] }>(userId, "GET", "/auth/me");
    expect(me.data.roles).toEqual(["USER", "TUTOR"]);
    expect(me.data.permissions).toContain("service.manage");

    const [profile] = await database.db
      .select()
      .from(tutorProfiles)
      .where(eq(tutorProfiles.userId, userId));
    expect(profile).toMatchObject({ experienceYears: 7, timeZone: "Asia/Karachi" });
    expect(profile!.slug).toMatch(/^zoe-applicant-\d+$/);
    const count = (
      table: typeof tutorLanguages | typeof tutorQualifications | typeof tutorSpecializations,
    ) => database.db.$count(table, eq(table.tutorId, userId));
    expect([
      await count(tutorLanguages),
      await count(tutorQualifications),
      await count(tutorSpecializations),
    ]).toEqual([3, 1, 1]);

    const audit = await database.db.select().from(auditLogs).where(eq(auditLogs.resourceId, id));
    expect(audit).toMatchObject([{ action: "application.approve", actorId: admin }]);
    expect((await call(userId, "POST", "/applications")).status).toBe(403);
  });

  it("refuses a suspended applicant and changes nothing", async () => {
    const { userId, id } = await underReview();
    await database.db.update(users).set({ status: "SUSPENDED" }).where(eq(users.id, userId));
    expect((await review(id, "approve")).code).toBe("APPLICANT_INACTIVE");
    expect(await database.db.$count(tutorProfiles, eq(tutorProfiles.userId, userId))).toBe(0);
  });
});

describe("rejection and withdrawal", () => {
  it("explains the rejection, keeps the documents and allows a new application", async () => {
    const { userId, id } = await underReview();
    await review(id, "reject", "More experience is needed");
    expect((await call(userId, "GET", "/applications/me")).data).toMatchObject({
      status: "REJECTED",
      decisionReason: "More experience is needed",
    });
    expect([...files.keys()].some((key) => key.includes(id))).toBe(true);
    expect((await call<{ roles: string[] }>(userId, "GET", "/auth/me")).data.roles).toEqual([
      "USER",
    ]);
    expect((await call(userId, "POST", "/applications")).status).toBe(201);
  });

  it("requires a reason", async () => {
    const { id } = await underReview();
    expect((await review(id, "reject", " ")).status).toBe(400);
  });

  it("lets the applicant withdraw until the decision", async () => {
    const { userId, id } = await underReview();
    const path = `/applications/${id}/withdraw`;
    expect((await call(userId, "POST", path)).data.status).toBe("WITHDRAWN");
    expect((await call(userId, "POST", path)).code).toBe("INVALID_STATUS");
    expect((await review(id, "approve")).code).toBe("INVALID_STATUS");
  });
});

describe("profile picture", () => {
  it("replaces, shows and removes the picture without leaving files behind", async () => {
    const userId = await createUser();
    const mine = () => [...files.keys()].filter((key) => key.includes(userId));
    const put = () =>
      call<{ avatarUrl: string }>(userId, "PUT", "/profiles/me/avatar", PNG, "image/png");
    expect((await put()).data.avatarUrl).toContain("/avatars/");
    await put();
    expect(mine()).toHaveLength(1);
    const pdf = await call(userId, "PUT", "/profiles/me/avatar", PDF, "application/pdf");
    expect(pdf.code).toBe("INVALID_FILE");
    await call(userId, "DELETE", "/profiles/me/avatar");
    expect(mine()).toHaveLength(0);
  });
});

describe("account deletion", () => {
  it("erases the application, its documents and the picture", async () => {
    const { userId, id } = await submitted();
    await call(userId, "PUT", "/profiles/me/avatar", PNG, "image/png");
    expect((await call(userId, "DELETE", "/users/me")).status).toBe(204);
    expect([...files.keys()].filter((key) => key.includes(id) || key.includes(userId))).toEqual([]);
    expect(await database.db.$count(tutorDocuments, eq(tutorDocuments.applicationId, id))).toBe(0);
    const [row] = await database.db
      .select()
      .from(tutorApplications)
      .where(eq(tutorApplications.id, id));
    expect(row).toMatchObject({ status: "WITHDRAWN", fullName: null, dateOfBirth: null });
    // Reviewers can still open the anonymous record.
    expect((await call(admin, "GET", `/admin/applications/${id}`)).status).toBe(200);
  });

  it("keeps everything if a file cannot be removed", async () => {
    const { userId, id } = await submitted();
    const remove = vi.spyOn(storage, "remove").mockRejectedValueOnce(new Error("offline"));
    expect((await call(userId, "DELETE", "/users/me")).status).toBe(500);
    remove.mockRestore();
    expect((await call(userId, "GET", "/applications/me")).data.status).toBe("PENDING");
    expect(
      await database.db.$count(
        tutorApplicationEvents,
        eq(tutorApplicationEvents.applicationId, id),
      ),
    ).toBe(1);
  });
});

describe("administration", () => {
  it("counts applications and users", async () => {
    await submitted();
    const overview = await call<Record<string, number>>(admin, "GET", "/admin/overview");
    expect(overview.data.pendingApplications).toBeGreaterThan(0);
    expect(overview.data.tutors).toBeGreaterThan(0);
    expect((await call(student, "GET", "/admin/overview")).status).toBe(403);
  });

  it("shows sensitive audit entries to superadmins only", async () => {
    await database.db.insert(auditLogs).values({
      actorId: superAdmin,
      actorRoles: ["USER", "SUPER_ADMIN"],
      action: "secret.test",
      resourceType: "test",
      resourceId: "1",
      isSensitive: true,
    });
    const list = (id: string) => call<object[]>(id, "GET", "/admin/audit-logs?action=secret.test");
    expect((await list(admin)).data).toEqual([]);
    expect((await list(superAdmin)).data).toMatchObject([
      { actorName: "Sample Superadmin", actorRoles: ["USER", "SUPER_ADMIN"] },
    ]);
    expect((await list(student)).status).toBe(403);
  });

  it("lets only a superadmin change the markup, within limits, and records it", async () => {
    const path = "/admin/settings/pricing.markup_bps";
    expect((await call(admin, "PUT", path, { value: 2000 })).status).toBe(403);
    expect((await call(superAdmin, "PUT", path, { value: 10_001 })).status).toBe(400);
    expect((await call(superAdmin, "PUT", path, { value: 12.5 })).status).toBe(400);
    expect((await call(superAdmin, "PUT", path, { value: 2000 })).data).toMatchObject({
      value: 2000,
    });
    const settings = await call<{ key: string; editable: boolean }[]>(
      admin,
      "GET",
      "/admin/settings",
    );
    expect(settings.data.every((setting) => !setting.editable)).toBe(true);
    const audit = await database.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.resourceId, "pricing.markup_bps"));
    expect(audit).toMatchObject([{ metadata: { from: 1500, to: 2000 } }]);
    expect((await call(superAdmin, "PUT", "/admin/settings/toString", { value: 1 })).status).toBe(
      404,
    );
  });
});

describe("notifications", () => {
  /** Who was told what about an application, in order. */
  const sent = async (id: string) =>
    (
      await database.db
        .select({
          userId: notifications.userId,
          type: notifications.type,
          body: notifications.body,
          deliveryId: notificationDeliveries.id,
        })
        .from(notifications)
        .leftJoin(
          notificationDeliveries,
          eq(notificationDeliveries.notificationId, notifications.id),
        )
        .where(sql`${notifications.data} -> 'resource' ->> 'id' = ${id}`)
        .orderBy(notifications.createdAt)
    ).map((row) => ({ ...row, isEmailed: row.deliveryId !== null }));

  it("follow the application, without the reason in the text", async () => {
    const { userId, id } = await underReview();
    await review(id, "request-info", "Where did you study?");
    await call(userId, "POST", `/applications/${id}/info-response`, { text: "In Lahore" });
    expect((await review(id, "reject", "The diploma is unreadable")).status).toBe(200);

    const all = await sent(id);
    const to = (user: string) => all.filter((row) => row.userId === user).map(({ type }) => type);
    expect(to(userId)).toEqual([
      "application.received",
      "application.under_review",
      "application.info_requested",
      "application.rejected",
    ]);
    expect(to(admin)).toEqual(["application.submitted", "application.info_answered"]);
    expect(to(superAdmin)).toEqual(["application.submitted"]);
    expect(to(student)).toEqual([]);
    expect(JSON.stringify(all)).not.toMatch(/diploma|Lahore|study/);
    expect(all.filter(({ isEmailed }) => !isEmailed).map(({ type }) => type)).toEqual([
      "application.under_review",
    ]);
  });

  it("tells a new tutor what to do next", async () => {
    const { userId, id } = await underReview();
    expect((await review(id, "approve")).status).toBe(200);
    expect((await sent(userId)).map(({ type }) => type)).toEqual(["application.approved"]);
  });
});

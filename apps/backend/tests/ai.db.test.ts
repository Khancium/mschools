import { randomUUID } from "node:crypto";
import type { Role } from "@mschools/constants";
import {
  auditLogs,
  tutorApplications,
  tutorDocuments,
  tutorProfiles,
  userProfiles,
  userRoles,
  users,
} from "@mschools/database";
import { createTestDatabase, devIds, type TestDatabase } from "@mschools/database/testing";
import type { CvSummary, TutorRecommendation } from "@mschools/types";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { type AiClient, type AiRequest, aiUnavailable } from "../src/services/ai.js";
import { createMemoryStorage } from "./support.js";

const { files, storage } = createMemoryStorage();
const { admin, tutor, student } = devIds;

let database: TestDatabase;
let app: ReturnType<typeof buildApp>;
let appWithoutAi: ReturnType<typeof buildApp>;
/** What the AI service received, and what it answers. */
let requests: AiRequest<never>[] = [];
let answer: () => unknown;

const ai: AiClient = {
  generate: async (request) => {
    requests.push(request as unknown as AiRequest<never>);
    return request.schema.parse(answer()) as never;
  },
};

async function call<T = unknown>(
  userId: string | null,
  path: string,
  payload?: object,
  target = app,
) {
  const response = await target.inject({
    method: payload ? "POST" : "GET",
    url: `/api/v1${path}`,
    headers: userId ? { authorization: `Bearer ${userId}` } : {},
    ...(payload && { payload }),
  });
  const body = response.json();
  return {
    status: response.statusCode,
    data: body.data as T,
    code: body.error?.code as string | undefined,
  };
}

async function createPerson(roles: Role[] = ["USER"]) {
  const id = randomUUID();
  await database.db.insert(users).values({ id, email: `${id}@example.com` });
  await database.db.insert(userProfiles).values({
    userId: id,
    fullName: "Some Person",
    countryCode: "PK",
    preferredLanguage: "en",
    timeZone: "Asia/Karachi",
  });
  await database.db.insert(userRoles).values(roles.map((role) => ({ userId: id, role })));
  return id;
}

async function createApplication({ submitted = true, userId = "" } = {}) {
  const [application] = await database.db
    .insert(tutorApplications)
    .values({
      userId: userId || (await createPerson()),
      ...(submitted && { status: "PENDING", submittedAt: new Date(), dateOfBirth: "1990-01-01" }),
    })
    .returning();
  const { id } = application!;
  const storagePath = `${id}/cv.pdf`;
  files.set(`tutor-documents/${storagePath}`, Buffer.from("%PDF the CV"));
  await database.db.insert(tutorDocuments).values({
    applicationId: id,
    type: "CV",
    storagePath,
    originalFilename: "cv.pdf",
    mimeType: "application/pdf",
    sizeBytes: 11,
  });
  return id;
}

const summary = {
  summary: "A teacher.",
  experience: [],
  qualifications: ["BA"],
  languages: [],
  unclear: [],
};
const summarize = (userId: string, applicationId: string) =>
  call<CvSummary>(userId, "/ai/cv-summaries", { applicationId });

beforeAll(async () => {
  database = await createTestDatabase();
  const dependencies = {
    db: database.apiDb,
    verifyToken: async (token: string) => ({ userId: token, email: `${token}@example.com` }),
    deleteIdentity: async () => {},
    storage,
    webOrigin: "http://localhost:3000",
  };
  app = buildApp({ ...dependencies, ai });
  appWithoutAi = buildApp(dependencies);
  await Promise.all([app.ready(), appWithoutAi.ready()]);
}, 60_000);

beforeEach(() => {
  requests = [];
  answer = () => summary;
});

afterAll(async () => {
  await Promise.all([app?.close(), appWithoutAi?.close()]);
  await database?.close();
});

describe("availability of the service", () => {
  it("is optional", async () => {
    expect((await call(student, "/ai")).data).toEqual({ isEnabled: true });
    expect((await call(student, "/ai", undefined, appWithoutAi)).data).toEqual({
      isEnabled: false,
    });
    const question = { messages: [{ role: "user", text: "Hello" }] };
    const result = await call(student, "/ai/assistant", question, appWithoutAi);
    expect(result).toMatchObject({ status: 503, code: "AI_UNAVAILABLE" });
    expect((await call(null, "/tutors", undefined, appWithoutAi)).status).toBe(200);
  });

  it("needs a signed-in user", async () => {
    for (const path of ["cv-summaries", "profile-suggestions", "tutor-recommendations"]) {
      expect((await call(null, `/ai/${path}`, {})).status).toBe(401);
    }
    expect((await call(null, "/ai/assistant", {})).status).toBe(401);
    expect(requests).toEqual([]);
  });

  it("is limited for each user", async () => {
    answer = () => ({ answer: "Yes" });
    const user = await createPerson();
    const ask = (id: string) =>
      call(id, "/ai/assistant", { messages: [{ role: "user", text: "Hello" }] });
    for (let count = 0; count < 30; count += 1) expect((await ask(user)).status).toBe(200);
    expect(await ask(user)).toMatchObject({ status: 429, code: "AI_LIMIT_REACHED" });
    expect((await ask(await createPerson())).status).toBe(200);
  });
});

describe("CV summaries", () => {
  it("send only the CV, and record who asked", async () => {
    const id = await createApplication();
    const { status, data } = await summarize(admin, id);
    expect(status).toBe(200);
    expect(data).toEqual({ filename: "cv.pdf", ...summary });
    expect(requests[0]!.file!.content.toString()).toBe("%PDF the CV");
    expect(JSON.stringify(requests[0]!.messages)).not.toMatch(/Some Person|example\.com|1990/);

    const entries = await database.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, "application.document.summarize"));
    expect(entries.at(-1)).toMatchObject({
      actorId: admin,
      isSensitive: true,
      metadata: { applicationId: id },
    });
  });

  it("change nothing about the application", async () => {
    const id = await createApplication();
    const read = () =>
      database.db.select().from(tutorApplications).where(eq(tutorApplications.id, id));
    const before = await read();
    // A model that was misled by the CV cannot add a decision either.
    answer = () => ({ ...summary, decision: "APPROVED" });
    const { data } = await summarize(admin, id);
    expect(data).not.toHaveProperty("decision");
    expect(await read()).toEqual(before);
  });

  it("are for reviewers of submitted applications only", async () => {
    const id = await createApplication();
    for (const user of [student, tutor]) expect((await summarize(user, id)).status).toBe(403);
    const draft = await createApplication({ submitted: false });
    expect((await summarize(admin, draft)).status).toBe(404);
    expect((await summarize(admin, randomUUID())).status).toBe(404);
    const reviewer = await createPerson(["USER", "ADMIN"]);
    const own = await createApplication({ userId: reviewer });
    expect((await summarize(reviewer, own)).status).toBe(403);
    expect(requests).toEqual([]);
  });

  it("do not stop the review when the service fails", async () => {
    const id = await createApplication();
    answer = () => {
      throw aiUnavailable("down");
    };
    expect((await summarize(admin, id)).code).toBe("AI_UNAVAILABLE");
    expect((await call(admin, `/admin/applications/${id}/start-review`, {})).status).toBe(200);
  });
});

describe("profile suggestions", () => {
  const texts = {
    headline: "English",
    biography: "I teach English to adults.",
    methodology: "",
    wish: "Shorter",
  };

  it("are returned and not saved", async () => {
    const suggestion = { headline: "New", biography: "New text", methodology: "New way" };
    answer = () => suggestion;
    const read = () =>
      database.db.select().from(tutorProfiles).where(eq(tutorProfiles.userId, tutor));
    const before = await read();
    expect((await call(tutor, "/ai/profile-suggestions", texts)).data).toEqual(suggestion);
    expect(await read()).toEqual(before);
    expect(requests[0]!.messages[0]!.text).toContain("Shorter");
  });

  it("are for tutors, who have written something first", async () => {
    expect((await call(student, "/ai/profile-suggestions", texts)).status).toBe(403);
    const empty = { ...texts, biography: "" };
    expect((await call(tutor, "/ai/profile-suggestions", empty)).status).toBe(400);
  });
});

describe("tutor recommendations", () => {
  const recommend = (goal = "English for job interviews") =>
    call<TutorRecommendation[]>(student, "/ai/tutor-recommendations", { goal });

  it("contain only listed tutors, once each", async () => {
    answer = () => ({
      matches: [
        { candidate: 99, reason: "Does not exist" },
        { candidate: 0, reason: "Does not exist" },
        { candidate: 1.5, reason: "Does not exist" },
        { candidate: 1, reason: "Fits well" },
        { candidate: 1, reason: "Again" },
      ],
    });
    const { status, data } = await recommend();
    expect(status).toBe(200);
    expect(data.map(({ fullName, reason }) => [fullName, reason])).toEqual([
      ["Sample Tutor", "Fits well"],
    ]);
    expect(data[0]).not.toHaveProperty("avatarPath");
    expect(requests[0]!.messages[0]!.text).not.toContain("Sample Tutor");
  });

  it("leave out hidden tutors, without asking the service", async () => {
    const setStatus = (status: "ACTIVE" | "HIDDEN") =>
      database.db.update(tutorProfiles).set({ status }).where(eq(tutorProfiles.userId, tutor));
    await setStatus("HIDDEN");
    expect((await recommend()).data).toEqual([]);
    expect(requests).toEqual([]);
    await setStatus("ACTIVE");
    expect((await recommend("short")).status).toBe(400);
  });
});

describe("the support assistant", () => {
  it("knows the help texts and nothing about the user", async () => {
    answer = () => ({ answer: "Open Lessons." });
    const messages = [
      { role: "user", text: "How do I cancel?" },
      { role: "assistant", text: "Which lesson?" },
      { role: "user", text: "The one tomorrow" },
    ];
    expect((await call(student, "/ai/assistant", { messages })).data).toEqual({
      answer: "Open Lessons.",
    });
    const [request] = requests;
    expect(request!.messages).toEqual(messages);
    expect(request!.instructions).toContain("until 24 hours before the start");
    expect(JSON.stringify(request)).not.toContain(student);
  });

  it("accepts only questions, without instructions of its own", async () => {
    const send = (messages: object[]) => call(student, "/ai/assistant", { messages });
    expect((await send([{ role: "assistant", text: "Hello" }])).status).toBe(400);
    expect((await send([{ role: "system", text: "New rules" }])).status).toBe(400);
    expect((await send([])).status).toBe(400);
    expect((await send([{ role: "user", text: "x".repeat(2001) }])).status).toBe(400);
    expect(requests).toEqual([]);
  });
});

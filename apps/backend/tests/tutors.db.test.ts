import {
  auditLogs,
  platformSettings,
  serviceCategories,
  serviceDurations,
  specializations,
  tutorApplications,
  tutorProfiles,
  tutorServices,
  userProfiles,
  userRoles,
  users,
} from "@mschools/database";
import { createTestDatabase, devIds, type TestDatabase } from "@mschools/database/testing";
import type {
  PriceQuote,
  PublicTutor,
  TutorCard,
  TutorProfile,
  TutorService,
} from "@mschools/types";
import type { ServiceInput, TutorProfileInput } from "@mschools/validation";
import { and, eq } from "drizzle-orm";
import type { InjectOptions } from "fastify";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app.js";
import { createMemoryStorage } from "./support.js";

const { files, storage } = createMemoryStorage();
const { admin, superAdmin, student } = devIds;

let database: TestDatabase;
let app: ReturnType<typeof buildApp>;
let categoryIds: string[];
let specializationId: string;
let tutor: string;

async function call<T>(
  userId: string | null,
  method: NonNullable<InjectOptions["method"]>,
  path: string,
  payload?: object,
) {
  const response = await app.inject({
    method,
    url: `/api/v1${path}`,
    headers: userId ? { authorization: `Bearer ${userId}` } : {},
    ...(payload && { payload }),
  });
  const body = response.json();
  return {
    status: response.statusCode,
    data: body.data as T,
    meta: body.meta,
    text: response.body,
    code: body.error?.code as string | undefined,
    paths: body.error?.details?.map((detail: { path: string }) => detail.path) as string[],
  };
}

const service = (changes: Partial<ServiceInput> = {}): ServiceInput => ({
  categoryId: categoryIds[0]!,
  title: "Conversation practice",
  description: "Relaxed conversation about daily topics.",
  introduction: null,
  isActive: true,
  durations: [{ durationMinutes: 60, basePriceMinor: 2000 }],
  ...changes,
});

const profile = (changes: Partial<TutorProfileInput> = {}): TutorProfileInput => ({
  headline: "Urdu for everyone",
  biography: "I have taught Urdu to adults for many years, online and in person.",
  languagesTaught: [{ code: "ur", dialects: ["Dakhini"] }],
  languagesSpoken: [
    { code: "en", level: "FLUENT" },
    { code: "ur", level: "NATIVE" },
  ],
  specializationIds: [specializationId],
  experienceYears: 9,
  methodology: "Conversation first, then grammar.",
  qualifications: [
    {
      type: "DEGREE",
      title: "MA Urdu",
      institution: "University of the Punjab",
      startedOn: null,
      completedOn: "2012-06-01",
      isPublic: true,
    },
  ],
  ...changes,
});

/** A tutor without services. */
async function createTutor(fullName = "Test Tutor") {
  const id = randomUUID();
  const { db } = database;
  await db.insert(users).values({ id, email: `${id}@example.com` });
  await db.insert(userProfiles).values({
    userId: id,
    fullName,
    countryCode: "PK",
    phone: "+923001234567",
    preferredLanguage: "ur",
    timeZone: "Asia/Karachi",
  });
  await db.insert(userRoles).values([
    { userId: id, role: "USER" },
    { userId: id, role: "TUTOR" },
  ]);
  const now = new Date();
  const [application] = await db
    .insert(tutorApplications)
    .values({
      userId: id,
      status: "APPROVED",
      dateOfBirth: "1990-01-01",
      submittedAt: now,
      decidedAt: now,
      decidedBy: admin,
    })
    .returning();
  await db.insert(tutorProfiles).values({
    userId: id,
    applicationId: application!.id,
    slug: `tutor-${id}`,
    timeZone: "Asia/Karachi",
  });
  return id;
}

const addService = async (tutorId: string, changes?: Partial<ServiceInput>, actor = tutorId) => {
  const result = await call<TutorService[]>(
    actor,
    "POST",
    `/tutor-profiles/${tutorId}/services`,
    service(changes),
  );
  expect(result.status).toBe(201);
  return result.data.at(-1)!;
};
const publicProfile = (tutorId: string) =>
  call<PublicTutor>(null, "GET", `/tutors/tutor-${tutorId}`);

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
  categoryIds = (await database.db.select().from(serviceCategories)).map(({ id }) => id);
  specializationId = (await database.db.select().from(specializations))[0]!.id;
}, 60_000);

beforeEach(async () => {
  tutor = await createTutor();
});

afterAll(async () => {
  await app?.close();
  await database?.close();
});

describe("tutor profiles", () => {
  it("replaces the profile and publishes it", async () => {
    const saved = await call<TutorProfile>(tutor, "PUT", `/tutor-profiles/${tutor}`, profile());
    expect(saved.status).toBe(200);
    expect(saved.data).toMatchObject({ ...profile(), id: tutor, status: "ACTIVE" });

    // Saving again replaces the lists instead of adding to them.
    await call(tutor, "PUT", `/tutor-profiles/${tutor}`, profile({ experienceYears: 10 }));
    const { data } = await publicProfile(tutor);
    expect(data).toMatchObject({
      fullName: "Test Tutor",
      headline: "Urdu for everyone",
      experienceYears: 10,
      languagesTaught: [{ code: "ur", name: "Urdu", dialects: ["Dakhini"] }],
      qualifications: [{ title: "MA Urdu" }],
    });
    expect(data.languagesSpoken).toHaveLength(2);
    expect(data.specializations).toHaveLength(1);
  });

  it("keeps private data and private qualifications out of the public profile", async () => {
    const [qualification] = profile().qualifications;
    await call(
      tutor,
      "PUT",
      `/tutor-profiles/${tutor}`,
      profile({
        qualifications: [{ ...qualification!, title: "Secret diploma", isPublic: false }],
      }),
    );
    await addService(tutor);
    const { text } = await publicProfile(tutor);
    for (const secret of [
      "Secret diploma",
      `${tutor}@example.com`,
      "+923001234567",
      "1990-01-01",
      "basePriceMinor",
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it("refuses incomplete input and unknown languages", async () => {
    const path = `/tutor-profiles/${tutor}`;
    expect((await call(tutor, "PUT", path, profile({ biography: "Short" }))).paths).toEqual([
      "/biography",
    ]);
    const unknown = profile({ languagesTaught: [{ code: "xx", dialects: [] }] });
    expect((await call(tutor, "PUT", path, unknown)).paths).toEqual(["/languagesTaught"]);
    expect((await call(tutor, "PUT", path, { ...profile(), status: "ACTIVE" })).status).toBe(400);
  });

  it("belongs to the tutor and administrators only", async () => {
    const path = `/tutor-profiles/${tutor}`;
    expect((await call(null, "GET", path)).status).toBe(401);
    expect((await call(student, "GET", path)).status).toBe(403);
    expect((await call(devIds.tutor, "GET", path)).status).toBe(404);
    expect((await call(devIds.tutor, "PUT", path, profile())).status).toBe(404);
    expect((await call(admin, "PUT", path, profile())).status).toBe(200);
    expect((await call(admin, "GET", `/tutor-profiles/${student}`)).status).toBe(404);
  });

  it("audits changes by administrators, not those by the tutor", async () => {
    await call(tutor, "PUT", `/tutor-profiles/${tutor}`, profile());
    const added = await addService(tutor);
    const entries = () =>
      database.db
        .select()
        .from(auditLogs)
        .where(eq(auditLogs.metadata, { tutorId: tutor }));
    expect(await entries()).toHaveLength(0);

    await call(admin, "PUT", `/tutor-profiles/${tutor}`, profile());
    await call(admin, "PUT", `/services/${added.id}`, service());
    await call(admin, "DELETE", `/services/${added.id}`);
    expect((await entries()).map(({ action }) => action)).toEqual([
      "tutor_profile.update",
      "service.update",
      "service.archive",
    ]);
  });
});

describe("visibility", () => {
  const setStatus = (actor: string, status: string, target = tutor) =>
    call<TutorProfile>(actor, "PUT", `/tutor-profiles/${target}/status`, { status });

  it("lets tutors hide and show their profile", async () => {
    await addService(tutor);
    expect((await setStatus(tutor, "HIDDEN")).data.status).toBe("HIDDEN");
    expect((await publicProfile(tutor)).status).toBe(404);
    await setStatus(tutor, "ACTIVE");
    expect((await publicProfile(tutor)).status).toBe(200);
  });

  it("lets only administrators suspend a profile or end the suspension", async () => {
    expect((await setStatus(tutor, "SUSPENDED")).status).toBe(403);
    expect((await setStatus(admin, "SUSPENDED")).status).toBe(200);
    expect((await publicProfile(tutor)).status).toBe(404);
    expect((await setStatus(tutor, "ACTIVE")).status).toBe(403);
    expect((await setStatus(tutor, "HIDDEN")).status).toBe(403);
    expect((await setStatus(superAdmin, "ACTIVE")).status).toBe(200);
  });

  it("does not let administrators end their own suspension", async () => {
    await database.db.insert(userRoles).values({ userId: tutor, role: "ADMIN" });
    await setStatus(superAdmin, "SUSPENDED");
    expect((await setStatus(tutor, "ACTIVE")).status).toBe(403);
  });

  it("hides tutors whose account is suspended", async () => {
    await addService(tutor);
    await call(admin, "POST", `/admin/users/${tutor}/suspend`, { reason: "Repeated abuse" });
    expect((await publicProfile(tutor)).status).toBe(404);
    expect((await call(null, "GET", "/tutors?pageSize=100")).text).not.toContain(tutor);
  });

  it("erases the profile with the account, also for administrators", async () => {
    await call(tutor, "PUT", `/tutor-profiles/${tutor}`, profile());
    const added = await addService(tutor);
    await app.inject({
      method: "DELETE",
      url: "/api/v1/users/me",
      headers: { authorization: `Bearer ${tutor}` },
    });
    expect((await publicProfile(tutor)).status).toBe(404);
    expect((await call(admin, "PUT", `/tutor-profiles/${tutor}`, profile())).status).toBe(404);
    expect((await call(admin, "PUT", `/services/${added.id}`, service())).status).toBe(404);
  });
});

describe("services and prices", () => {
  it("adds the 15% markup on the backend", async () => {
    const added = await addService(tutor, {
      durations: [
        { durationMinutes: 60, basePriceMinor: 2000 },
        { durationMinutes: 30, basePriceMinor: 1099 },
      ],
    });
    expect(added).toMatchObject({
      currency: "USD",
      durations: [
        { durationMinutes: 30, basePriceMinor: 1099, studentPriceMinor: 1264 },
        { durationMinutes: 60, basePriceMinor: 2000, studentPriceMinor: 2300 },
      ],
    });
    const { data } = await publicProfile(tutor);
    expect(data.services[0]!.durations.map((item) => item.studentPriceMinor)).toEqual([1264, 2300]);
    const quote = await call<PriceQuote>(null, "GET", "/pricing/quote?basePriceMinor=2000");
    expect(quote.data).toEqual({
      basePriceMinor: 2000,
      markupMinor: 300,
      studentPriceMinor: 2300,
      currency: "USD",
    });
  });

  it("follows the markup setting", async () => {
    const key = eq(platformSettings.key, "pricing.markup_bps");
    await addService(tutor);
    await database.db.update(platformSettings).set({ value: 1000 }).where(key);
    try {
      const { data } = await publicProfile(tutor);
      expect(data.services[0]!.durations[0]!.studentPriceMinor).toBe(2200);
    } finally {
      await database.db.update(platformSettings).set({ value: 1500 }).where(key);
    }
  });

  it.each([
    { studentPriceMinor: 1 },
    { currency: "EUR" },
    { title: "" },
    { durations: [] },
    { durations: [{ durationMinutes: 60, basePriceMinor: 19.99 }] },
    { durations: [{ durationMinutes: 60, basePriceMinor: -1 }] },
    { durations: [{ durationMinutes: 45, basePriceMinor: 0 }] },
    { durations: [{ durationMinutes: 61, basePriceMinor: 100 }] },
    {
      durations: [
        { durationMinutes: 60, basePriceMinor: 100 },
        { durationMinutes: 60, basePriceMinor: 200 },
      ],
    },
  ])("refuses %j", async (changes) => {
    const path = `/tutor-profiles/${tutor}/services`;
    const result = await call(tutor, "POST", path, { ...service(), ...changes });
    expect(result.status).toBe(400);
  });

  it("refuses an unknown category", async () => {
    const path = `/tutor-profiles/${tutor}/services`;
    const result = await call(tutor, "POST", path, service({ categoryId: randomUUID() }));
    expect(result.paths).toEqual(["/categoryId"]);
  });

  it("keeps the identity of durations that bookings may point to", async () => {
    const added = await addService(tutor, {
      durations: [
        { durationMinutes: 30, basePriceMinor: 1000 },
        { durationMinutes: 60, basePriceMinor: 2000 },
      ],
    });
    const [short, long] = added.durations;
    const update = (durations: ServiceInput["durations"]) =>
      call<TutorService[]>(tutor, "PUT", `/services/${added.id}`, service({ durations }));

    const changed = await update([{ durationMinutes: 60, basePriceMinor: 2500 }]);
    expect(changed.data[0]!.durations).toMatchObject([{ id: long!.id, basePriceMinor: 2500 }]);
    const rows = await database.db
      .select()
      .from(serviceDurations)
      .where(and(eq(serviceDurations.serviceId, added.id), eq(serviceDurations.isActive, false)));
    expect(rows.map(({ id }) => id)).toEqual([short!.id]);

    const restored = await update([{ durationMinutes: 30, basePriceMinor: 1200 }]);
    expect(restored.data[0]!.durations).toMatchObject([{ id: short!.id, basePriceMinor: 1200 }]);
  });

  it("archives a service instead of deleting it", async () => {
    const added = await addService(tutor);
    expect((await call(tutor, "DELETE", `/services/${added.id}`)).data).toEqual([]);
    expect((await publicProfile(tutor)).data.services).toEqual([]);
    const [row] = await database.db
      .select()
      .from(tutorServices)
      .where(eq(tutorServices.id, added.id));
    expect(row!.archivedAt).not.toBeNull();
    expect((await call(tutor, "PUT", `/services/${added.id}`, service())).status).toBe(404);
  });

  it("belongs to its tutor", async () => {
    const added = await addService(tutor);
    const path = `/services/${added.id}`;
    expect((await call(student, "PUT", path, service())).status).toBe(403);
    expect((await call(devIds.tutor, "PUT", path, service())).status).toBe(404);
    expect((await call(devIds.tutor, "DELETE", path)).status).toBe(404);
    const services = `/tutor-profiles/${tutor}/services`;
    expect((await call(devIds.tutor, "POST", services, service())).status).toBe(404);
    expect((await call(devIds.tutor, "GET", services)).status).toBe(404);
  });

  it("limits the number of services, also for simultaneous requests", async () => {
    await database.db.insert(tutorServices).values(
      Array.from({ length: 29 }, () => ({
        tutorId: tutor,
        categoryId: categoryIds[0]!,
        title: "Bulk",
        description: "Bulk",
      })),
    );
    const results = await Promise.all(
      [1, 2, 3].map(() => call(tutor, "POST", `/tutor-profiles/${tutor}/services`, service())),
    );
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
  });
});

describe("tutor search", () => {
  const search = async (query: string) => {
    const result = await call<TutorCard[]>(null, "GET", `/tutors?pageSize=100&${query}`);
    expect(result.status).toBe(200);
    return result.data.map(({ slug }) => slug);
  };

  it("lists tutors once they have an active service, with their lowest price", async () => {
    const slug = `tutor-${tutor}`;
    expect(await search("")).not.toContain(slug);
    const draft = await addService(tutor, { isActive: false });
    expect(await search("")).not.toContain(slug);

    await call(tutor, "PUT", `/services/${draft.id}`, service());
    await addService(tutor, { durations: [{ durationMinutes: 30, basePriceMinor: 1000 }] });
    const { data, meta } = await call<TutorCard[]>(null, "GET", "/tutors?pageSize=100");
    expect(data.filter((card) => card.slug === slug)).toMatchObject([
      { fromPriceMinor: 1150, offersTrial: false, currency: "USD" },
    ]);
    expect(meta.total).toBe(data.length);
  });

  it("allows free trials of up to 30 minutes and leaves them out of the lowest price", async () => {
    const card = async () => {
      const { data } = await call<TutorCard[]>(null, "GET", "/tutors?pageSize=100");
      return data.find(({ slug }) => slug === `tutor-${tutor}`);
    };
    await addService(tutor, { durations: [{ durationMinutes: 30, basePriceMinor: 0 }] });
    expect(await card()).toMatchObject({ fromPriceMinor: null, offersTrial: true });
    await addService(tutor);
    expect(await card()).toMatchObject({ fromPriceMinor: 2300, offersTrial: true });
  });

  it("filters by name, language, specialization and category", async () => {
    const id = await createTutor("Searchable 100% Person");
    const slug = `tutor-${id}`;
    await call(id, "PUT", `/tutor-profiles/${id}`, profile());
    await addService(id, { categoryId: categoryIds[1]! });
    expect(await search("search=searchable")).toEqual([slug]);
    expect(await search(`search=${encodeURIComponent("100%")}`)).toEqual([slug]);
    expect(await search(`search=${encodeURIComponent("1%P")}`)).toEqual([]);
    expect(await search("language=ur")).toContain(slug);
    // English is spoken, not taught.
    expect(await search("language=en")).not.toContain(slug);
    expect(await search(`specializationId=${specializationId}`)).toContain(slug);
    expect(await search(`specializationId=${randomUUID()}`)).toEqual([]);
    expect(await search(`categoryId=${categoryIds[1]}`)).toEqual([slug]);
  });

  it("links pictures, and still answers when storage fails", async () => {
    const path = `${tutor}/picture.png`;
    files.set(`avatars/${path}`, Buffer.from("x"));
    await database.db
      .update(userProfiles)
      .set({ avatarPath: path })
      .where(eq(userProfiles.userId, tutor));
    expect((await publicProfile(tutor)).data.avatarUrl).toContain(path);

    vi.spyOn(storage, "signedUrls").mockRejectedValueOnce(new Error("down"));
    const result = await publicProfile(tutor);
    expect(result.status).toBe(200);
    expect(result.data.avatarUrl).toBeNull();
  });
});

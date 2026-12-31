import { randomUUID } from "node:crypto";
import {
  auditLogs,
  bookingReservations,
  bookings,
  notifications,
  serviceDurations,
  tutorProfiles,
  tutorServices,
  userProfiles,
  userRoles,
  users,
} from "@mschools/database";
import { createTestDatabase, devIds, type TestDatabase } from "@mschools/database/testing";
import type { Booking, BookingSummary, TutorAvailability } from "@mschools/types";
import type { AvailabilityInput } from "@mschools/validation";
import { eq, sql } from "drizzle-orm";
import type { InjectOptions } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { createMemoryStorage } from "./support.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const { admin, tutor, student, service, duration } = devIds;

let database: TestDatabase;
let app: ReturnType<typeof buildApp>;
let trial: string;
let lessonOfTeacher: string;
/** Three days ahead at 09:00 UTC. */
let nine: number;

const iso = (instant: number) => new Date(instant).toISOString();

async function call<T = Booking>(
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
  const body = response.body ? response.json() : {};
  return {
    status: response.statusCode,
    data: body.data as T,
    code: body.error?.code as string | undefined,
    paths: body.error?.details?.map((detail: { path: string }) => detail.path) as string[],
  };
}

/** Every day from 09:00 to 17:00 UTC. */
const availability = (changes: Partial<AvailabilityInput> = {}): AvailabilityInput => ({
  timeZone: "UTC",
  bufferMinutes: 0,
  minNoticeMinutes: 1440,
  maxAdvanceDays: 60,
  weekly: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, startMinute: 540, endMinute: 1020 })),
  ...changes,
});
const setAvailability = async (changes?: Partial<AvailabilityInput>) => {
  const path = `/tutor-profiles/${tutor}/availability`;
  const result = await call<TutorAvailability>(tutor, "PUT", path, availability(changes));
  expect(result.status).toBe(200);
  return result.data;
};

const slots = async (from: number, to: number, durationId = duration) =>
  (
    await call<string[]>(
      null,
      "GET",
      `/slots?durationId=${durationId}&from=${iso(from)}&to=${iso(to)}`,
    )
  ).data;

const book = (userId: string, startsAt: number, changes: object = {}) =>
  call(userId, "POST", "/bookings", {
    serviceDurationId: duration,
    startsAt: iso(startsAt),
    note: null,
    expectedPriceMinor: 2300,
    ...changes,
  });

async function createStudent() {
  const id = randomUUID();
  await database.db.insert(users).values({ id, email: `${id}@example.com` });
  await database.db.insert(userProfiles).values({
    userId: id,
    fullName: "Another Student",
    countryCode: "GB",
    preferredLanguage: "en",
    timeZone: "Europe/London",
  });
  await database.db.insert(userRoles).values({ userId: id, role: "USER" });
  return id;
}

/** Moves a booking in time, as if it had been made earlier. */
const moveTo = (id: string, startsAt: number) =>
  database.db.transaction(async (tx) => {
    const ends = startsAt + HOUR;
    await tx
      .update(bookings)
      .set({ startsAt: new Date(startsAt), endsAt: new Date(ends) })
      .where(eq(bookings.id, id));
    await tx
      .update(bookingReservations)
      .set({ period: sql`tstzrange(${iso(startsAt)}, ${iso(ends)})` })
      .where(eq(bookingReservations.bookingId, id));
  });

beforeAll(async () => {
  database = await createTestDatabase();
  app = buildApp({
    db: database.apiDb,
    verifyToken: async (token) => ({ userId: token, email: `${token}@example.com` }),
    deleteIdentity: async () => {},
    storage: createMemoryStorage().storage,
    webOrigin: "http://localhost:3000",
  });
  await app.ready();
  const [row] = await database.db
    .insert(serviceDurations)
    .values({ serviceId: service, durationMinutes: 30, basePriceMinor: 0 })
    .returning();
  trial = row!.id;
}, 60_000);

beforeEach(async () => {
  await database.db.execute(sql`truncate bookings, availability_exceptions cascade`);
  nine = Math.floor(Date.now() / DAY) * DAY + 3 * DAY + 9 * HOUR;
  await setAvailability();
});

afterAll(async () => {
  await app?.close();
  await database?.close();
});

describe("availability", () => {
  const path = `/tutor-profiles/${tutor}/availability`;

  it("replaces weekly times and rules", async () => {
    const weekly = [
      { weekday: 1, startMinute: 540, endMinute: 720 },
      { weekday: 1, startMinute: 780, endMinute: 1020 },
    ];
    const saved = await setAvailability({ weekly, timeZone: "Asia/Karachi", bufferMinutes: 15 });
    expect(saved).toMatchObject({ weekly, timeZone: "Asia/Karachi", bufferMinutes: 15 });
    expect((await setAvailability({ weekly: [] })).weekly).toEqual([]);
  });

  it.each([
    { weekly: [{ weekday: 1, startMinute: 600, endMinute: 540 }] },
    { weekly: [{ weekday: 1, startMinute: 545, endMinute: 600 }] },
    { weekly: [{ weekday: 8, startMinute: 540, endMinute: 600 }] },
    {
      weekly: [
        { weekday: 1, startMinute: 540, endMinute: 660 },
        { weekday: 1, startMinute: 630, endMinute: 720 },
      ],
    },
    { timeZone: "Mars/Olympus" },
    { bufferMinutes: 500 },
  ])("refuses %j", async (changes) => {
    const result = await call(tutor, "PUT", path, { ...availability(), ...changes });
    expect(result.status).toBe(400);
  });

  it("belongs to the tutor and administrators", async () => {
    expect((await call(null, "GET", path)).status).toBe(401);
    expect((await call(student, "GET", path)).status).toBe(403);
    expect((await call(admin, "PUT", path, availability())).status).toBe(200);
  });

  it("adds and removes time off in the tutor's time zone", async () => {
    await setAvailability({ timeZone: "Asia/Karachi" });
    const date = iso(nine).slice(0, 10);
    const exceptions = `/tutor-profiles/${tutor}/availability-exceptions`;
    const added = await call<TutorAvailability>(tutor, "POST", exceptions, {
      type: "UNAVAILABLE",
      start: { date, minute: 0 },
      end: { date, minute: 1440 },
      reason: "Holiday",
    });
    const [exception] = added.data.exceptions;
    expect(exception).toMatchObject({
      startsAt: iso(nine - 14 * HOUR),
      endsAt: iso(nine + 10 * HOUR),
    });
    expect(await slots(nine - 9 * HOUR, nine + 5 * HOUR)).toEqual([]);

    const removed = await call<TutorAvailability>(
      tutor,
      "DELETE",
      `${exceptions}/${exception!.id}`,
    );
    expect(removed.data.exceptions).toEqual([]);
    expect(await slots(nine - 9 * HOUR, nine + 5 * HOUR)).not.toEqual([]);
  });

  it("refuses time off that is over or ends before it starts", async () => {
    const exceptions = `/tutor-profiles/${tutor}/availability-exceptions`;
    const off = (start: string, end: string) =>
      call(tutor, "POST", exceptions, {
        type: "UNAVAILABLE",
        start: { date: start, minute: 0 },
        end: { date: end, minute: 0 },
        reason: null,
      });
    expect((await off("2020-01-01", "2020-01-02")).paths).toEqual(["/end"]);
    expect((await off("2090-01-02", "2090-01-01")).paths).toEqual(["/end"]);
  });
});

describe("slots", () => {
  it("lists free times and hides taken ones", async () => {
    expect(await slots(nine, nine + 2 * HOUR)).toEqual(
      [0, 0.5, 1, 1.5].map((hours) => iso(nine + hours * HOUR)),
    );
    await book(student, nine + HOUR);
    expect(await slots(nine, nine + 3 * HOUR)).toEqual(
      [0, 2, 2.5].map((hours) => iso(nine + hours * HOUR)),
    );
  });

  it("keeps the minimum notice and the booking window", async () => {
    await setAvailability({ minNoticeMinutes: 4 * 1440, maxAdvanceDays: 5 });
    expect(await slots(nine, nine + 8 * HOUR)).toEqual([]);
    expect(await slots(nine + DAY, nine + DAY + 8 * HOUR)).not.toEqual([]);
    expect(await slots(nine + 4 * DAY, nine + 5 * DAY)).toEqual([]);
  });

  it("hides the tutor's own lessons as a student", async () => {
    const teacher = await createStudent();
    // Written directly: only the times matter here.
    await database.db.transaction(async (tx) => {
      const { rows } = await tx.execute<{ application_id: string }>(
        sql`insert into tutor_applications (user_id, status, date_of_birth, submitted_at, decided_at, decided_by)
            values (${teacher}, 'APPROVED', '1990-01-01', now(), now(), ${admin}) returning id as application_id`,
      );
      await tx.insert(tutorProfiles).values({
        userId: teacher,
        applicationId: rows[0]!.application_id,
        slug: teacher,
        timeZone: "UTC",
      });
      const [own] = await tx.select().from(tutorServices).where(eq(tutorServices.id, service));
      const [copy] = await tx
        .insert(tutorServices)
        .values({
          tutorId: teacher,
          categoryId: own!.categoryId,
          title: "Copy",
          description: "Copy",
          isActive: true,
        })
        .returning();
      const [length] = await tx
        .insert(serviceDurations)
        .values({ serviceId: copy!.id, durationMinutes: 60, basePriceMinor: 2000 })
        .returning();
      await tx.insert(userRoles).values({ userId: teacher, role: "TUTOR" });
      lessonOfTeacher = length!.id;
    });
    await call(teacher, "PUT", `/tutor-profiles/${teacher}/availability`, availability());
    expect((await book(tutor, nine, { serviceDurationId: lessonOfTeacher })).status).toBe(201);
    expect(await slots(nine, nine + HOUR)).toEqual([]);
    // The same person cannot take one lesson while teaching another.
    await book(student, nine + 2 * HOUR);
    const clash = await book(tutor, nine + 2 * HOUR, { serviceDurationId: lessonOfTeacher });
    expect(clash.code).toBe("STUDENT_BUSY");
  });

  it("answers only for lessons on offer", async () => {
    const path = `/slots?durationId=${duration}&from=${iso(nine)}&to=${iso(nine + HOUR)}`;
    await call(tutor, "PUT", `/tutor-profiles/${tutor}/status`, { status: "HIDDEN" });
    try {
      expect((await call(null, "GET", path)).status).toBe(404);
      expect((await book(student, nine)).status).toBe(404);
    } finally {
      await call(tutor, "PUT", `/tutor-profiles/${tutor}/status`, { status: "ACTIVE" });
    }
    const tooLong = `/slots?durationId=${duration}&from=${iso(nine)}&to=${iso(nine + 40 * DAY)}`;
    expect((await call(null, "GET", tooLong)).status).toBe(400);
  });
});

describe("booking", () => {
  it("confirms at once and keeps the price", async () => {
    const { status, data } = await book(student, nine, { note: "Grammar please" });
    expect(status).toBe(201);
    expect(data).toMatchObject({
      status: "CONFIRMED",
      viewer: "STUDENT",
      startsAt: iso(nine),
      endsAt: iso(nine + HOUR),
      studentPriceMinor: 2300,
      basePriceMinor: null,
      studentNote: "Grammar please",
      cancelUntil: iso(nine - DAY),
      actions: { cancel: true, complete: false, reportNoShow: false },
      events: [{ toStatus: "CONFIRMED", actorName: "Sample Student" }],
    });

    const price = (basePriceMinor: number) =>
      database.db
        .update(serviceDurations)
        .set({ basePriceMinor })
        .where(eq(serviceDurations.id, duration));
    await price(5000);
    try {
      const seen = await call(tutor, "GET", `/bookings/${data.id}`);
      expect(seen.data).toMatchObject({
        viewer: "TUTOR",
        basePriceMinor: 2000,
        studentPriceMinor: 2300,
      });
      expect((await book(student, nine + 2 * HOUR)).code).toBe("PRICE_CHANGED");
    } finally {
      await price(2000);
    }
  });

  it.each([
    ["outside the tutor's hours", () => nine - HOUR],
    ["between the half hours", () => nine + 10 * 60_000],
    ["in the past", () => nine - 10 * DAY],
    ["too soon", () => nine - 3 * DAY],
    ["too far ahead", () => nine + 90 * DAY],
  ])("refuses a time %s", async (_name, startsAt) => {
    expect((await book(student, startsAt())).code).toBe("SLOT_UNAVAILABLE");
  });

  it("refuses the tutor's own lessons and signed-out visitors", async () => {
    expect((await book(tutor, nine)).status).toBe(403);
    const body = { serviceDurationId: duration, startsAt: iso(nine) };
    expect((await call(null, "POST", "/bookings", body)).status).toBe(401);
  });

  it("gives one slot to only one of several simultaneous students", async () => {
    const others = await Promise.all([1, 2, 3, 4].map(createStudent));
    const results = await Promise.all(others.map((id) => book(id, nine)));
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409, 409, 409]);
    expect(await database.db.$count(bookings)).toBe(1);
  });

  it("does not let a student take two lessons at the same time", async () => {
    await setAvailability();
    const results = await Promise.all([book(student, nine), book(student, nine + HOUR / 2)]);
    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it("keeps the buffer after each lesson", async () => {
    await setAvailability({ bufferMinutes: 30 });
    await book(student, nine + 2 * HOUR);
    const other = await createStudent();
    expect((await book(other, nine + 3 * HOUR)).code).toBe("SLOT_UNAVAILABLE");
    expect((await book(other, nine + HOUR)).code).toBe("SLOT_UNAVAILABLE");
    expect((await book(other, nine + 3.5 * HOUR)).status).toBe(201);
    expect((await book(other, nine + HOUR / 2)).status).toBe(201);
  });

  it("allows one free trial with a tutor, unless it was cancelled", async () => {
    const free = { serviceDurationId: trial, expectedPriceMinor: 0 };
    const first = await book(student, nine, free);
    expect(first.data).toMatchObject({ studentPriceMinor: 0, durationMinutes: 30 });
    expect((await book(student, nine + 2 * HOUR, free)).code).toBe("TRIAL_USED");
    await call(student, "POST", `/bookings/${first.data.id}/cancel`, {
      reason: "ILLNESS",
      note: null,
    });
    expect((await book(student, nine + 2 * HOUR, free)).status).toBe(201);
  });

  it("creates no notification yet", async () => {
    await book(student, nine);
    expect(await database.db.$count(notifications)).toBe(0);
  });
});

describe("cancelling and finishing", () => {
  const cancel = (userId: string, id: string, reason = "SCHEDULE_CONFLICT") =>
    call(userId, "POST", `/bookings/${id}/cancel`, { reason, note: "Sorry" });
  const finish = (userId: string, id: string) => call(userId, "POST", `/bookings/${id}/complete`);
  const noShow = (userId: string, id: string, party: string) =>
    call(userId, "POST", `/bookings/${id}/no-show`, { party });
  const booked = async () => (await book(student, nine)).data.id;

  it.each([
    [student, "CANCELLED_BY_STUDENT"],
    [tutor, "CANCELLED_BY_TUTOR"],
    [admin, "CANCELLED_BY_ADMIN"],
  ])("lets %s cancel and frees the slot", async (userId, status) => {
    const id = await booked();
    const result = await cancel(userId, id);
    expect(result.data).toMatchObject({
      status,
      cancellationReason: "SCHEDULE_CONFLICT",
      actions: { cancel: false },
    });
    expect(result.data.events).toHaveLength(2);
    expect((await cancel(userId, id)).code).toBe("INVALID_STATUS");
    expect((await book(await createStudent(), nine)).status).toBe(201);
  });

  it("requires 24 hours of notice, except from administrators", async () => {
    const id = await booked();
    await moveTo(id, Date.now() + DAY - 60_000);
    expect((await cancel(student, id)).code).toBe("CANCELLATION_TOO_LATE");
    expect((await cancel(tutor, id)).code).toBe("CANCELLATION_TOO_LATE");
    expect((await call(student, "GET", `/bookings/${id}`)).data.actions.cancel).toBe(false);
    await moveTo(id, Date.now() + DAY + 60_000);
    expect((await call(student, "GET", `/bookings/${id}`)).data.actions.cancel).toBe(true);
    await moveTo(id, Date.now() + HOUR);
    expect((await cancel(admin, id, "POLICY")).status).toBe(200);
  });

  it("keeps administrative reasons to administrators", async () => {
    expect((await cancel(student, await booked(), "POLICY")).status).toBe(403);
  });

  it("completes a lesson only once it is over", async () => {
    const id = await booked();
    expect((await finish(tutor, id)).code).toBe("LESSON_NOT_OVER");
    await moveTo(id, Date.now() - HOUR / 2);
    expect((await finish(tutor, id)).code).toBe("LESSON_NOT_OVER");
    await moveTo(id, Date.now() - 2 * HOUR);
    expect((await finish(student, id)).status).toBe(403);
    expect((await finish(tutor, id)).data.status).toBe("COMPLETED");
    expect((await cancel(admin, id)).code).toBe("INVALID_STATUS");
  });

  it("reports absence only after the start", async () => {
    const id = await booked();
    expect((await noShow(tutor, id, "STUDENT")).code).toBe("LESSON_NOT_STARTED");
    await moveTo(id, Date.now() - 60_000);
    expect((await noShow(student, id, "TUTOR")).status).toBe(403);
    expect((await noShow(tutor, id, "TUTOR")).status).toBe(403);
    expect((await noShow(admin, id, "TUTOR")).data).toMatchObject({
      status: "NO_SHOW",
      noShowParty: "TUTOR",
    });
  });

  it("hides bookings from other people and audits administrators", async () => {
    const id = await booked();
    const stranger = await createStudent();
    expect((await call(stranger, "GET", `/bookings/${id}`)).status).toBe(404);
    expect((await cancel(stranger, id)).status).toBe(404);
    expect((await call(admin, "GET", `/bookings/${id}`)).data.viewer).toBe("ADMIN");
    await cancel(admin, id, "DISPUTE");
    const entries = await database.db.select().from(auditLogs).where(eq(auditLogs.resourceId, id));
    expect(entries).toMatchObject([
      { action: "booking.update", metadata: { from: "CONFIRMED", to: "CANCELLED_BY_ADMIN" } },
    ]);
  });
});

describe("lists", () => {
  const list = async (userId: string, path: string) => {
    const result = await call<BookingSummary[]>(userId, "GET", path);
    expect(result.status).toBe(200);
    return result.data.map(({ id }) => id);
  };

  it("separates upcoming from past lessons, by role", async () => {
    const later = (await book(student, nine + 3 * HOUR)).data.id;
    const sooner = (await book(student, nine)).data.id;
    const old = (await book(student, nine + 5 * HOUR)).data.id;
    await moveTo(old, Date.now() - 5 * HOUR);
    expect(await list(student, "/bookings")).toEqual([sooner, later]);
    expect(await list(student, "/bookings?period=past")).toEqual([old]);
    expect(await list(student, "/bookings?role=tutor")).toEqual([]);
    expect(await list(tutor, "/bookings?role=tutor")).toEqual([sooner, later]);
    const { data } = await call<{ upcomingBookings: number }>(tutor, "GET", "/users/me/overview");
    expect(data.upcomingBookings).toBe(2);
  });

  it("lets only administrators search all bookings", async () => {
    const { id, bookingNumber } = (await book(student, nine)).data;
    expect((await call(tutor, "GET", "/admin/bookings")).status).toBe(403);
    expect(await list(admin, "/admin/bookings?search=sample%20stud")).toEqual([id]);
    expect(await list(admin, `/admin/bookings?search=${bookingNumber}`)).toEqual([id]);
    expect(await list(admin, "/admin/bookings?status=COMPLETED")).toEqual([]);
  });
});

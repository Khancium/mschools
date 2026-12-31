import {
  auditLogs,
  courseCategories,
  courseEnrollments,
  courses,
  tutorApplications,
  tutorProfiles,
  userProfiles,
  userRoles,
  users,
} from "@mschools/database";
import { createTestDatabase, devIds, type TestDatabase } from "@mschools/database/testing";
import type {
  CourseCard,
  CourseLesson,
  CourseStudent,
  CourseSummary,
  Enrollment,
  EnrollmentDetail,
  FileLink,
  ManagedCourse,
  PublicCourse,
} from "@mschools/types";
import type { CourseInput, CourseLessonInput } from "@mschools/validation";
import { eq } from "drizzle-orm";
import type { InjectOptions } from "fastify";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { createMemoryStorage } from "./support.js";

const { files, storage } = createMemoryStorage();
const { admin } = devIds;

let database: TestDatabase;
let app: ReturnType<typeof buildApp>;
let categoryId: string;
let tutor: string;
let student: string;

async function call<T = ManagedCourse>(
  userId: string | null,
  method: NonNullable<InjectOptions["method"]>,
  path: string,
  payload?: object,
  type?: string,
) {
  const response = await app.inject({
    method,
    url: `/api/v1${path}`,
    headers: {
      ...(userId && { authorization: `Bearer ${userId}` }),
      ...(type && { "content-type": type }),
    },
    ...(payload && { payload }),
  });
  const body = response.body ? response.json() : {};
  return {
    status: response.statusCode,
    data: body.data as T,
    meta: body.meta,
    text: response.body,
    code: body.error?.code as string | undefined,
    paths: body.error?.details?.map((detail: { path: string }) => detail.path) as string[],
  };
}

async function createPerson(fullName: string) {
  const id = randomUUID();
  await database.db.insert(users).values({ id, email: `${id}@example.com` });
  await database.db.insert(userProfiles).values({
    userId: id,
    fullName,
    countryCode: "PK",
    preferredLanguage: "en",
    timeZone: "Asia/Karachi",
  });
  await database.db.insert(userRoles).values({ userId: id, role: "USER" });
  return id;
}

async function createTutor() {
  const id = await createPerson("Course Tutor");
  await database.db.insert(userRoles).values({ userId: id, role: "TUTOR" });
  const now = new Date();
  const [application] = await database.db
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
  await database.db.insert(tutorProfiles).values({
    userId: id,
    applicationId: application!.id,
    slug: `tutor-${id}`,
    timeZone: "Asia/Karachi",
  });
  return id;
}

const details = (changes: Partial<CourseInput> = {}): CourseInput => ({
  title: "Everyday Urdu",
  description: "Learn to talk about daily life in Urdu.",
  categoryId,
  languageCode: "ur",
  level: "BEGINNER",
  objectives: ["Introduce yourself"],
  ...changes,
});

const lesson = (title: string, changes: Partial<CourseLessonInput> = {}): CourseLessonInput => ({
  title,
  content: `Content of ${title}`,
  isPreview: false,
  ...changes,
});

const create = async (tutorId = tutor, changes?: Partial<CourseInput>) => {
  const { status, data } = await call(
    tutorId,
    "POST",
    `/tutor-profiles/${tutorId}/courses`,
    details(changes),
  );
  expect(status).toBe(201);
  return data;
};

const setStatus = (id: string, status: string, actor = tutor) =>
  call(actor, "PUT", `/managed-courses/${id}/status`, { status });

/** One module with a preview lesson and two ordinary lessons. */
async function createPublished() {
  const { id } = await create();
  let course = (await call(tutor, "POST", `/managed-courses/${id}/modules`, { title: "Basics" }))
    .data;
  for (const input of [
    lesson("Greetings", { isPreview: true }),
    lesson("Numbers"),
    lesson("Colours"),
  ]) {
    const path = `/course-modules/${course.modules[0]!.id}/lessons`;
    course = (await call(tutor, "POST", path, input)).data;
  }
  expect((await setStatus(id, "PUBLISHED")).status).toBe(200);
  const lessonIds = course.modules[0]!.lessons.map((item) => item.id);
  return { ...course, status: "PUBLISHED" as const, lessonIds };
}

const enroll = (courseId: string, studentId = student) =>
  call<EnrollmentDetail>(studentId, "POST", "/enrollments", { courseId });
const complete = (enrollmentId: string, lessonId: string, isCompleted = true) =>
  call<EnrollmentDetail>(student, "PUT", `/enrollments/${enrollmentId}/lessons/${lessonId}`, {
    isCompleted,
  });
const openLesson = (userId: string | null, id: string) =>
  call<CourseLesson>(userId, "GET", `/course-lessons/${id}`);
const publicCourse = (slug: string) => call<PublicCourse>(null, "GET", `/courses/${slug}`);

const png = Buffer.from("\x89PNG\r\n\x1a\n----", "latin1");
const pdf = Buffer.from("%PDF-1.7 worksheet");
const mp3 = Buffer.from("ID3 audio");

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
  categoryId = (await database.db.select().from(courseCategories))[0]!.id;
}, 60_000);

beforeEach(async () => {
  files.clear();
  [tutor, student] = await Promise.all([createTutor(), createPerson("Course Student")]);
});

afterAll(async () => {
  await app?.close();
  await database?.close();
});

describe("editing a course", () => {
  it("starts as a draft that only the tutor and administrators see", async () => {
    const course = await create();
    expect(course).toMatchObject({ status: "DRAFT", title: "Everyday Urdu", modules: [] });
    expect(course.slug).toMatch(/^everyday-urdu-[0-9a-f]{8}$/);
    expect((await publicCourse(course.slug)).status).toBe(404);

    const path = `/managed-courses/${course.id}`;
    expect((await call(admin, "GET", path)).status).toBe(200);
    expect((await call(await createTutor(), "GET", path)).status).toBe(404);
    expect((await call(student, "GET", path)).status).toBe(403);
    expect((await call(null, "GET", path)).status).toBe(401);
  });

  it("refuses changes by another tutor", async () => {
    const course = await createPublished();
    const other = await createTutor();
    const [module] = course.modules;
    const [first] = course.lessonIds;
    const attempts = await Promise.all([
      call(other, "POST", `/tutor-profiles/${tutor}/courses`, details()),
      call(other, "PUT", `/managed-courses/${course.id}`, details({ title: "Taken over" })),
      setStatus(course.id, "ARCHIVED", other),
      call(other, "POST", `/managed-courses/${course.id}/modules`, { title: "Extra" }),
      call(other, "PUT", `/course-modules/${module!.id}`, { title: "Renamed" }),
      call(other, "DELETE", `/course-modules/${module!.id}`),
      call(other, "PUT", `/course-lessons/${first}`, lesson("Changed")),
      call(other, "DELETE", `/course-lessons/${first}`),
      call(
        other,
        "POST",
        `/course-lessons/${first}/files?type=IMAGE&title=Photo`,
        png,
        "image/png",
      ),
      call(other, "PUT", `/managed-courses/${course.id}/cover`, png, "image/png"),
      call(other, "GET", `/managed-courses/${course.id}/enrollments`),
      call(other, "GET", `/tutor-profiles/${tutor}/courses`),
    ]);
    expect(attempts.map(({ status }) => status)).toEqual(attempts.map(() => 404));
    expect(files.size).toBe(0);
  });

  it("checks the category, language and price", async () => {
    const path = `/tutor-profiles/${tutor}/courses`;
    const unknown = details({ categoryId: randomUUID(), languageCode: "xx" });
    expect(await call(tutor, "POST", path, unknown)).toMatchObject({
      status: 400,
      paths: ["/categoryId", "/languageCode"],
    });
    expect((await call(tutor, "POST", path, { ...details(), priceMinor: 100 })).status).toBe(400);
  });

  it("orders modules and lessons", async () => {
    const { id } = await create();
    for (const title of ["One", "Two", "Three"]) {
      await call(tutor, "POST", `/managed-courses/${id}/modules`, { title });
    }
    const course = (await call(tutor, "GET", `/managed-courses/${id}`)).data;
    const titles = (value: ManagedCourse) => value.modules.map(({ title }) => title);
    const [one, two, three] = course.modules;
    const move = async (moduleId: string, position: number) =>
      titles((await call(tutor, "PUT", `/course-modules/${moduleId}/position`, { position })).data);
    expect(await move(three!.id, 1)).toEqual(["Three", "One", "Two"]);
    expect(await move(three!.id, 2)).toEqual(["One", "Three", "Two"]);
    expect(await move(one!.id, 99)).toEqual(["Three", "Two", "One"]);
    const removed = await call(tutor, "DELETE", `/course-modules/${two!.id}`);
    expect(titles(removed.data)).toEqual(["Three", "One"]);
    const added = await call(tutor, "POST", `/managed-courses/${id}/modules`, { title: "Four" });
    expect(titles(added.data)).toEqual(["Three", "One", "Four"]);
    expect((await call(tutor, "PUT", `/course-modules/${two!.id}`, { title: "Back" })).status).toBe(
      404,
    );

    const published = await createPublished();
    const last = published.lessonIds[2]!;
    const moved = await call(tutor, "PUT", `/course-lessons/${last}/position`, { position: 1 });
    expect(moved.data.modules[0]!.lessons.map(({ title }) => title)).toEqual([
      "Colours",
      "Greetings",
      "Numbers",
    ]);
  });

  it("keeps order when two modules are added at the same time", async () => {
    const { id } = await create();
    const results = await Promise.all(
      ["First", "Second", "Third"].map((title) =>
        call(tutor, "POST", `/managed-courses/${id}/modules`, { title }),
      ),
    );
    expect(results.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect((await call(tutor, "GET", `/managed-courses/${id}`)).data.modules).toHaveLength(3);
  });

  it("publishes only a course with lessons, and keeps at least one", async () => {
    const { id } = await create();
    expect((await setStatus(id, "PUBLISHED")).code).toBe("COURSE_EMPTY");
    const course = await createPublished();
    expect((await setStatus(course.id, "PUBLISHED")).code).toBe("INVALID_STATUS");
    expect((await setStatus(course.id, "DRAFT")).status).toBe(400);
    const [module] = course.modules;
    expect((await call(tutor, "DELETE", `/course-modules/${module!.id}`)).code).toBe(
      "COURSE_EMPTY",
    );
    expect((await publicCourse(course.slug)).data.modules[0]!.lessons).toHaveLength(3);
  });

  it("audits changes by administrators only", async () => {
    const course = await create();
    const path = `/managed-courses/${course.id}`;
    await call(tutor, "PUT", path, details({ title: "By the tutor" }));
    await call(admin, "PUT", path, details({ title: "By an administrator" }));
    const entries = await database.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.resourceId, course.id));
    expect(entries).toMatchObject([{ action: "course.update", actorId: admin }]);
  });
});

describe("the catalog", () => {
  it("shows published courses with their outline, without content", async () => {
    const course = await createPublished();
    const list = await call<CourseCard[]>(
      null,
      "GET",
      `/courses?search=Everyday&language=ur&level=BEGINNER&categoryId=${categoryId}&pageSize=100`,
    );
    expect(list.data.find(({ slug }) => slug === course.slug)).toMatchObject({
      tutorName: "Course Tutor",
      lessonCount: 3,
      language: "Urdu",
    });
    const other = await call<CourseCard[]>(null, "GET", "/courses?level=ADVANCED");
    expect(other.data).toEqual([]);

    const page = await publicCourse(course.slug);
    expect(page.data.modules[0]!.lessons).toMatchObject([
      { title: "Greetings", isPreview: true },
      { title: "Numbers", isPreview: false },
      { title: "Colours", isPreview: false },
    ]);
    expect(page.text).not.toContain("Content of");
  });

  it("leaves out archived courses and those of hidden tutors", async () => {
    const course = await createPublished();
    await call(tutor, "PUT", `/tutor-profiles/${tutor}/status`, { status: "HIDDEN" });
    expect((await publicCourse(course.slug)).status).toBe(404);
    expect((await enroll(course.id)).status).toBe(404);
    await call(tutor, "PUT", `/tutor-profiles/${tutor}/status`, { status: "ACTIVE" });
    expect((await publicCourse(course.slug)).status).toBe(200);
    await setStatus(course.id, "ARCHIVED");
    expect((await publicCourse(course.slug)).status).toBe(404);
    expect((await setStatus(course.id, "PUBLISHED")).status).toBe(200);
  });
});

describe("learning", () => {
  it("opens lessons to enrolled students, and previews to everyone signed in", async () => {
    const { id, lessonIds } = await createPublished();
    const [preview, second] = lessonIds as [string, string];
    expect((await openLesson(null, preview)).status).toBe(401);
    expect((await openLesson(student, preview)).data.content).toBe("Content of Greetings");
    expect(await openLesson(student, second)).toMatchObject({ status: 403, code: "NOT_ENROLLED" });
    expect((await openLesson(tutor, second)).status).toBe(200);
    expect((await openLesson(admin, second)).status).toBe(200);

    expect((await enroll(id)).data).toMatchObject({ status: "ACTIVE", completedLessons: 0 });
    expect((await openLesson(student, second)).data.content).toBe("Content of Numbers");
  });

  it("does not reveal lessons of a draft", async () => {
    const { id } = await create();
    const course = await call(tutor, "POST", `/managed-courses/${id}/modules`, { title: "Basics" });
    const path = `/course-modules/${course.data.modules[0]!.id}/lessons`;
    const added = await call(tutor, "POST", path, lesson("Secret", { isPreview: true }));
    const lessonId = added.data.modules[0]!.lessons[0]!.id;
    expect((await openLesson(student, lessonId)).status).toBe(404);
    expect((await enroll(id)).status).toBe(404);
  });

  it("enrols once, even with simultaneous requests, and never the tutor", async () => {
    const { id } = await createPublished();
    const results = await Promise.all([enroll(id), enroll(id), enroll(id)]);
    expect(new Set(results.map(({ data }) => data.id)).size).toBe(1);
    expect((await enroll(id, tutor)).status).toBe(403);
    expect((await call<Enrollment[]>(student, "GET", "/enrollments")).data).toHaveLength(1);
  });

  it("tracks progress and completes the course", async () => {
    const { id, lessonIds } = await createPublished();
    const enrollmentId = (await enroll(id)).data.id;
    expect((await complete(enrollmentId, lessonIds[0]!)).data).toMatchObject({
      status: "ACTIVE",
      completedLessons: 1,
      lessonCount: 3,
    });
    await complete(enrollmentId, lessonIds[0]!);
    await complete(enrollmentId, lessonIds[1]!);
    const finished = await complete(enrollmentId, lessonIds[2]!);
    expect(finished.data).toMatchObject({ status: "COMPLETED", completedLessons: 3 });
    expect(finished.data.completedAt).not.toBeNull();
    expect((await complete(enrollmentId, lessonIds[2]!, false)).data).toMatchObject({
      status: "ACTIVE",
      completedAt: null,
      completedLessons: 2,
    });

    // Without the last open lesson, everything is done.
    await call(tutor, "DELETE", `/course-lessons/${lessonIds[2]}`);
    const after = await call<EnrollmentDetail>(student, "GET", `/enrollments/${enrollmentId}`);
    expect(after.data).toMatchObject({ status: "COMPLETED", completedLessons: 2, lessonCount: 2 });
  });

  it("accepts progress only for lessons of the course, and only from the student", async () => {
    const [mine, other] = [await createPublished(), await createPublished()];
    const enrollmentId = (await enroll(mine.id)).data.id;
    expect((await complete(enrollmentId, other.lessonIds[0]!)).status).toBe(404);
    const stranger = await createPerson("Stranger");
    const path = `/enrollments/${enrollmentId}`;
    expect((await call(stranger, "GET", path)).status).toBe(404);
    expect((await call(stranger, "DELETE", path)).status).toBe(404);
    expect(
      (await call(stranger, "PUT", `${path}/lessons/${mine.lessonIds[0]}`, { isCompleted: true }))
        .status,
    ).toBe(404);
  });

  it("keeps progress when a student leaves and returns", async () => {
    const { id, lessonIds } = await createPublished();
    const enrollmentId = (await enroll(id)).data.id;
    await complete(enrollmentId, lessonIds[0]!);
    expect((await call(student, "DELETE", `/enrollments/${enrollmentId}`)).status).toBe(204);
    expect((await openLesson(student, lessonIds[1]!)).status).toBe(403);
    expect((await call<Enrollment[]>(student, "GET", "/enrollments")).data).toEqual([]);
    expect((await enroll(id)).data).toMatchObject({ id: enrollmentId, completedLessons: 1 });
  });

  it("keeps access to an archived course for its students", async () => {
    const { id, lessonIds } = await createPublished();
    await enroll(id);
    await setStatus(id, "ARCHIVED");
    expect((await openLesson(student, lessonIds[1]!)).status).toBe(200);
    expect((await enroll(id, await createPerson("Late"))).status).toBe(404);
  });

  it("lets the tutor see students and remove access", async () => {
    const { id, lessonIds } = await createPublished();
    const enrollmentId = (await enroll(id)).data.id;
    const path = `/managed-courses/${id}/enrollments`;
    const students = await call<CourseStudent[]>(tutor, "GET", path);
    expect(students.data).toMatchObject([{ studentName: "Course Student", status: "ACTIVE" }]);
    expect(students.text).not.toContain("@example.com");

    const setAccess = (actor: string, hasAccess: boolean) =>
      call(actor, "PUT", `/enrollments/${enrollmentId}/access`, { hasAccess });
    expect((await setAccess(await createTutor(), false)).status).toBe(404);
    expect((await setAccess(student, true)).status).toBe(403);
    expect((await setAccess(tutor, false)).status).toBe(204);
    expect((await openLesson(student, lessonIds[1]!)).status).toBe(403);
    expect((await enroll(id)).code).toBe("ENROLLMENT_REVOKED");
    expect((await setAccess(admin, true)).status).toBe(204);
    expect((await openLesson(student, lessonIds[1]!)).status).toBe(200);
    const [entry] = await database.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.resourceId, enrollmentId));
    expect(entry).toMatchObject({ action: "enrollment.restore", actorId: admin });
  });
});

describe("materials", () => {
  it("stores files privately and links them only for people with access", async () => {
    const { id, lessonIds } = await createPublished();
    const path = `/course-lessons/${lessonIds[1]}/files`;
    const query = "?type=WORKSHEET&title=Counting";
    const added = await call(tutor, "POST", `${path}${query}`, pdf, "application/pdf");
    const [resource] = added.data.modules[0]!.lessons[1]!.resources;
    expect(resource).toMatchObject({ type: "WORKSHEET", externalUrl: null, sizeBytes: pdf.length });
    expect([...files.keys()][0]).toMatch(new RegExp(`^course-files/${id}/[0-9a-f-]+\\.pdf$`));
    expect(added.text).not.toContain(".pdf");

    const link = (userId: string | null) =>
      call<FileLink>(userId, "POST", `/course-resources/${resource!.id}/link`);
    expect((await link(null)).status).toBe(401);
    expect((await link(student)).status).toBe(403);
    await enroll(id);
    expect((await link(student)).data.url).toContain("download=Counting.pdf");

    expect((await call(tutor, "DELETE", `/course-resources/${resource!.id}`)).status).toBe(200);
    expect(files.size).toBe(0);
    expect((await link(student)).status).toBe(404);
  });

  it("checks the content of files against their type", async () => {
    const { lessonIds } = await createPublished();
    const upload = (type: string, content: Buffer, mimeType: string) =>
      call(
        tutor,
        "POST",
        `/course-lessons/${lessonIds[0]}/files?type=${type}&title=Material`,
        content,
        mimeType,
      );
    expect((await upload("AUDIO", mp3, "audio/mpeg")).status).toBe(200);
    expect((await upload("AUDIO", pdf, "audio/mpeg")).code).toBe("INVALID_FILE");
    expect((await upload("IMAGE", pdf, "application/pdf")).code).toBe("INVALID_FILE");
    expect((await upload("VIDEO_LINK", mp3, "audio/mpeg")).status).toBe(400);
    expect(files.size).toBe(1);
  });

  it("accepts only complete https links", async () => {
    const { lessonIds } = await createPublished();
    const add = (url: string) =>
      call(tutor, "POST", `/course-lessons/${lessonIds[0]}/links`, {
        type: "VIDEO_LINK",
        title: "Pronunciation",
        url,
      });
    expect((await add("https://video.example.com/watch?v=1")).status).toBe(200);
    for (const url of ["javascript:alert(1)", "http://example.com", "example.com"]) {
      expect((await add(url)).status).toBe(400);
    }
  });

  it("replaces and removes the cover", async () => {
    const { id, slug } = await createPublished();
    const path = `/managed-courses/${id}/cover`;
    const first = await call(tutor, "PUT", path, png, "image/png");
    expect(first.data.coverUrl).toContain("https://files.test/course-files/");
    await call(tutor, "PUT", path, png, "image/png");
    expect(files.size).toBe(1);
    expect((await publicCourse(slug)).data.coverUrl).toContain("https://files.test/");
    expect((await call(tutor, "DELETE", path)).data.coverUrl).toBeNull();
    expect(files.size).toBe(0);
  });
});

describe("moderation", () => {
  it("hides a course from everyone except its tutor, until it is shown again", async () => {
    const { id, slug, lessonIds } = await createPublished();
    const enrollmentId = (await enroll(id)).data.id;
    const moderate = (actor: string, reason: string | null) =>
      call(actor, "PUT", `/admin/courses/${id}/moderation`, { reason });
    expect((await moderate(tutor, null)).status).toBe(403);
    expect((await moderate(admin, "Copied material")).data.moderationReason).toBe(
      "Copied material",
    );
    expect((await publicCourse(slug)).status).toBe(404);
    expect((await openLesson(student, lessonIds[0]!)).status).toBe(404);
    expect((await complete(enrollmentId, lessonIds[0]!)).status).toBe(404);
    const [mine] = (await call<Enrollment[]>(student, "GET", "/enrollments")).data;
    expect(mine).toMatchObject({ isAvailable: false });
    expect((await call(tutor, "GET", `/managed-courses/${id}`)).data.moderationReason).toBe(
      "Copied material",
    );
    await moderate(admin, null);
    expect((await publicCourse(slug)).status).toBe(200);
  });

  it("lists every course for administrators only", async () => {
    const { id } = await createPublished();
    const list = await call<CourseSummary[]>(admin, "GET", "/admin/courses?status=PUBLISHED");
    expect(list.data[0]).toMatchObject({ id, lessonCount: 3, studentCount: 0, isHidden: false });
    expect((await call(tutor, "GET", "/admin/courses")).status).toBe(403);
  });
});

it("archives courses and ends enrolments when an account is deleted", async () => {
  const { id, lessonIds } = await createPublished();
  const enrollmentId = (await enroll(id)).data.id;
  expect((await call(tutor, "DELETE", "/users/me")).status).toBe(204);
  const [course] = await database.db.select().from(courses).where(eq(courses.id, id));
  expect(course!.status).toBe("ARCHIVED");
  expect((await openLesson(student, lessonIds[1]!)).status).toBe(200);
  expect((await call(student, "DELETE", "/users/me")).status).toBe(204);
  const [enrollment] = await database.db
    .select()
    .from(courseEnrollments)
    .where(eq(courseEnrollments.id, enrollmentId));
  expect(enrollment!.status).toBe("WITHDRAWN");
});

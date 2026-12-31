import { randomUUID } from "node:crypto";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client, type QueryResult } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase } from "../client.ts";
import { devIds, seedDevelopment } from "../seeds/development.ts";
import { seedReference } from "../seeds/reference.ts";

// Deliberately ignores DATABASE_URL, so tests can never touch a configured database.
const serverUrl =
  process.env.TEST_DATABASE_URL ?? "postgres://postgres:postgres@127.0.0.1:54329/postgres";
const databaseName = `mschools_test_${randomUUID().replaceAll("-", "")}`;
const testUrl = new URL(serverUrl);
testUrl.pathname = `/${databaseName}`;

const server = new Client({ connectionString: serverUrl });
let database: ReturnType<typeof createDatabase>;
let client: Client;
let other: Client;

beforeAll(async () => {
  await server.connect();
  await server.query(`create database ${databaseName}`);
  // Stand-ins for the client roles that Supabase provides.
  for (const role of ["anon", "authenticated"]) {
    await server.query(
      `do $$ begin create role ${role} nologin; exception when duplicate_object then null; end $$`,
    );
  }
  database = createDatabase(testUrl.href);
  await migrate(database.db, { migrationsFolder: "./migrations" });
  await seedReference(database.db);
  await seedDevelopment(database.db);
  client = new Client({ connectionString: testUrl.href });
  other = new Client({ connectionString: testUrl.href });
  await Promise.all([client.connect(), other.connect()]);
}, 60_000);

afterAll(async () => {
  await Promise.all([client?.end(), other?.end(), database?.close()]);
  await server.query(`drop database if exists ${databaseName} with (force)`);
  await server.end();
});

/** Runs in a transaction that is always rolled back. Deferred checks run first. */
async function sandbox(run: () => Promise<unknown>) {
  await client.query("begin");
  try {
    await run();
    await client.query("set constraints all immediate");
  } finally {
    await client.query("rollback");
  }
}

const violates = (constraint: string) => expect.objectContaining({ constraint });

interface BookingInput {
  start?: string;
  status?: string;
  student?: string;
  base?: number;
  markup?: number;
  reserve?: boolean;
  buffer?: number;
}

async function book(input: BookingInput = {}, on: Client = client): Promise<string> {
  const { start = "2030-01-07T10:00Z", status = "CONFIRMED", base = 2000 } = input;
  const markup = input.markup ?? Math.floor((base * 1500 + 5000) / 10000);
  const result: QueryResult<{ id: string }> = await on.query(
    `insert into bookings (student_id, tutor_id, service_id, service_duration_id, status, starts_at,
       ends_at, student_time_zone, service_title, duration_minutes, currency, base_price_minor,
       markup_bps, markup_minor, student_price_minor)
     values ($1, $2, $3, $4, $5, $6::timestamptz, $6::timestamptz + interval '60 minutes',
       'Asia/Karachi', 'Lesson', 60, 'USD', $7, 1500, $8, $9) returning id`,
    [
      input.student ?? devIds.student,
      devIds.tutor,
      devIds.service,
      devIds.duration,
      status,
      start,
      base,
      markup,
      base + markup,
    ],
  );
  const id = result.rows[0]!.id;
  if (input.reserve ?? true) {
    await on.query(
      `insert into booking_reservations (booking_id, tutor_id, period)
       values ($1, $2, tstzrange($3::timestamptz, $3::timestamptz + make_interval(mins => $4)))`,
      [id, devIds.tutor, start, 60 + (input.buffer ?? 10)],
    );
  }
  return id;
}

describe("migrations and seeds", () => {
  it("creates all 37 tables with Row Level Security and a backend policy", async () => {
    const { rows } = await client.query(
      `select c.relname, c.relrowsecurity as rls,
         exists (select 1 from pg_policy p where p.polrelid = c.oid) as policy
       from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'`,
    );
    expect(rows).toHaveLength(37);
    expect(rows.filter((row) => !row.rls || !row.policy)).toEqual([]);
  });

  it("indexes every foreign key", async () => {
    const { rows } = await client.query(
      `select conrelid::regclass::text as "table", conname from pg_constraint c
       where contype = 'f' and connamespace = 'public'::regnamespace and not exists (
         select 1 from pg_index i where i.indrelid = c.conrelid and i.indpred is null
           and i.indkey[0] = any (c.conkey))`,
    );
    expect(rows).toEqual([]);
  });

  it("can seed twice without restoring a revoked permission", async () => {
    const mapping = `from role_permissions where role = 'ADMIN' and permission_key = 'report.view'`;
    await client.query(`delete ${mapping}`);
    await seedReference(database.db);
    await seedDevelopment(database.db);
    expect((await client.query(`select 1 ${mapping}`)).rowCount).toBe(0);
  });
});

describe("double booking", () => {
  it("accepts an adjacent lesson after the buffer", () =>
    sandbox(async () => {
      await book({ start: "2030-01-07T10:00Z" });
      await book({ start: "2030-01-07T11:10Z" });
    }));

  it.each(["2030-01-07T10:30Z", "2030-01-07T11:05Z"])("rejects an overlap at %s", (start) =>
    expect(
      sandbox(async () => {
        await book();
        await book({ start });
      }),
    ).rejects.toEqual(violates("booking_reservations_no_overlap")),
  );

  it("lets only one of two simultaneous bookings through", async () => {
    await Promise.all([client.query("begin"), other.query("begin")]);
    try {
      await book({}, client);
      const second = book({ student: devIds.admin }, other).then(
        () => "accepted",
        (error: { constraint?: string }) => error.constraint,
      );
      await client.query("commit");
      expect(await second).toBe("booking_reservations_no_overlap");
    } finally {
      await Promise.all([client.query("rollback"), other.query("rollback")]);
      await client.query("truncate bookings cascade");
    }
  });

  it("frees the slot after cancellation", () =>
    sandbox(async () => {
      const id = await book();
      await client.query(
        `update bookings set status = 'CANCELLED_BY_STUDENT', cancellation_reason = 'OTHER' where id = $1`,
        [id],
      );
      await client.query(
        "update booking_reservations set released_at = now() where booking_id = $1",
        [id],
      );
      await book();
    }));

  it("requires a reservation for a confirmed booking", () =>
    expect(sandbox(() => book({ reserve: false }))).rejects.toEqual(
      violates("bookings_reservation_required"),
    ));

  it("does not let a confirmed booking lose its reservation", () =>
    expect(
      sandbox(async () => {
        await book();
        await client.query("update booking_reservations set released_at = now()");
      }),
    ).rejects.toEqual(violates("bookings_reservation_required")));

  it("lets a draft exist without a reservation", () =>
    sandbox(() => book({ status: "DRAFT", reserve: false })));
});

describe("booking rules", () => {
  it.each([
    [2000, 300],
    [1999, 300],
    [1990, 299],
    [1, 0],
    [0, 0],
  ])("accepts a 15%% markup on %i of %i", (base, markup) => sandbox(() => book({ base, markup })));

  it("rejects a wrong markup", () =>
    expect(sandbox(() => book({ base: 2000, markup: 299 }))).rejects.toEqual(
      violates("bookings_markup_check"),
    ));

  it("rejects a tutor booking their own service", () =>
    expect(sandbox(() => book({ student: devIds.tutor }))).rejects.toEqual(
      violates("bookings_not_self_check"),
    ));

  it("requires a reason for a cancellation", () =>
    expect(sandbox(() => book({ status: "CANCELLED_BY_ADMIN", reserve: false }))).rejects.toEqual(
      violates("bookings_cancellation_check"),
    ));
});

describe("tutor applications", () => {
  const apply = (status: string, dateOfBirth: string | null) =>
    client.query(
      `insert into tutor_applications (user_id, status, date_of_birth, submitted_at)
       values ($1, $2, $3, now())`,
      [devIds.student, status, dateOfBirth],
    );

  it("lets a draft omit the date of birth but not a submission", async () => {
    await sandbox(() => apply("DRAFT", null));
    await sandbox(() => apply("PENDING", "1995-05-05"));
    await expect(sandbox(() => apply("PENDING", null))).rejects.toEqual(
      violates("tutor_applications_date_of_birth_check"),
    );
  });

  it("allows one open application per user", () =>
    expect(
      sandbox(async () => {
        await apply("PENDING", "1995-05-05");
        await apply("DRAFT", null);
      }),
    ).rejects.toEqual(violates("tutor_applications_one_open_unique")));

  it("rejects a decision by the applicant", () =>
    expect(
      sandbox(() =>
        client.query("update tutor_applications set decided_by = user_id where id = $1", [
          devIds.application,
        ]),
      ),
    ).rejects.toEqual(violates("tutor_applications_not_self_decided_check")));
});

describe("availability", () => {
  const open = (weekday: number, start: number, end: number) =>
    client.query(
      `insert into tutor_availability (tutor_id, weekday, start_minute, end_minute) values ($1, $2, $3, $4)`,
      [devIds.tutor, weekday, start, end],
    );

  it("accepts a break and rejects overlapping windows", async () => {
    await sandbox(async () => {
      await open(1, 540, 720);
      await open(1, 780, 1440);
      await open(2, 540, 720);
    });
    await expect(
      sandbox(async () => {
        await open(1, 540, 720);
        await open(1, 700, 800);
      }),
    ).rejects.toEqual(violates("tutor_availability_no_overlap"));
  });
});

describe("courses", () => {
  /** Creates a course with one module, two lessons and one enrolment. */
  async function course(slug: string) {
    const one = async (sql: string, values: unknown[]) =>
      (await client.query<{ id: string }>(`${sql} returning id`, values)).rows[0]!.id;
    const id = await one(
      `insert into courses (creator_id, category_id, slug, title, description, level, language_code)
       select $1, id, $2, 'Course', '', 'BEGINNER', 'en' from course_categories limit 1`,
      [devIds.tutor, slug],
    );
    const module = await one(
      "insert into course_modules (course_id, title, position) values ($1, 'Module', 1)",
      [id],
    );
    const lesson = (position: number) =>
      one(
        "insert into course_lessons (module_id, course_id, title, position) values ($1, $2, 'Lesson', $3)",
        [module, id, position],
      );
    const lessons = [await lesson(1), await lesson(2)];
    const enrollment = await one(
      "insert into course_enrollments (course_id, student_id) values ($1, $2)",
      [id, devIds.student],
    );
    return { id, module, lessons, enrollment };
  }

  it("rejects progress on a lesson from another course", () =>
    expect(
      sandbox(async () => {
        const a = await course("a");
        const b = await course("b");
        await client.query(
          "insert into lesson_progress (enrollment_id, lesson_id, course_id) values ($1, $2, $3)",
          [a.enrollment, b.lessons[0], a.id],
        );
      }),
    ).rejects.toEqual(violates("lesson_progress_lesson_fk")));

  it("swaps lesson positions in one transaction", () =>
    sandbox(async () => {
      const { lessons } = await course("a");
      await client.query("set constraints course_lessons_position_unique deferred");
      await client.query("update course_lessons set position = 2 where id = $1", [lessons[0]]);
      await client.query("update course_lessons set position = 1 where id = $1", [lessons[1]]);
    }));

  it("rejects a second enrolment", () =>
    expect(
      sandbox(async () => {
        const { id } = await course("a");
        await client.query(
          "insert into course_enrollments (course_id, student_id) values ($1, $2)",
          [id, devIds.student],
        );
      }),
    ).rejects.toEqual(violates("course_enrollments_course_id_student_id_unique")));
});

describe("access", () => {
  const as = (role: string, sql: string) =>
    sandbox(async () => {
      await client.query(`set local role ${role}`);
      await client.query(sql);
    });
  const denied = expect.objectContaining({ code: "42501" });

  it.each(["anon", "authenticated"])("denies %s direct access", (role) =>
    expect(as(role, "select * from users")).rejects.toEqual(denied),
  );

  it("lets the backend role complete a booking", () =>
    sandbox(async () => {
      await client.query("set local role mschools_api");
      const id = await book();
      await client.query(
        "insert into booking_events (booking_id, to_status) values ($1, 'CONFIRMED')",
        [id],
      );
      const { rowCount } = await client.query("select 1 from bookings where id = $1", [id]);
      expect(rowCount).toBe(1);
    }));

  it.each([
    "update audit_logs set action = 'x'",
    "delete from audit_logs",
    "delete from booking_events",
    "update tutor_application_events set note = 'x'",
    "delete from users",
    "delete from bookings",
    "alter table users add column x int",
    "create table x (id int)",
  ])("denies the backend role: %s", (sql) =>
    expect(as("mschools_api", sql)).rejects.toEqual(denied),
  );
});

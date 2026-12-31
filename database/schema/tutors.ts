import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  char,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts.ts";
import { tutorApplications } from "./applications.ts";
import { instant, timestamps } from "./columns.ts";
import { languageUse, qualificationType, tutorProfileStatus } from "./enums.ts";
import { languages, serviceCategories, specializations } from "./reference.ts";

export const tutorProfiles = pgTable(
  "tutor_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "restrict" }),
    applicationId: uuid("application_id")
      .notNull()
      .unique()
      .references(() => tutorApplications.id, { onDelete: "restrict" }),
    slug: text("slug").notNull().unique(),
    status: tutorProfileStatus("status").notNull().default("ACTIVE"),
    headline: text("headline"),
    biography: text("biography"),
    methodology: text("methodology"),
    experienceYears: smallint("experience_years"),
    timeZone: text("time_zone").notNull(),
    bufferMinutes: smallint("buffer_minutes").notNull().default(0),
    minNoticeMinutes: integer("min_notice_minutes").notNull().default(1440),
    maxAdvanceDays: smallint("max_advance_days").notNull().default(60),
    ...timestamps(),
  },
  (t) => [
    index("tutor_profiles_status_idx").on(t.status),
    check("tutor_profiles_experience_check", sql`${t.experienceYears} between 0 and 80`),
    check("tutor_profiles_buffer_check", sql`${t.bufferMinutes} between 0 and 240`),
    check("tutor_profiles_min_notice_check", sql`${t.minNoticeMinutes} >= 0`),
    check("tutor_profiles_max_advance_check", sql`${t.maxAdvanceDays} between 1 and 365`),
  ],
).enableRLS();

const tutorId = () =>
  uuid("tutor_id")
    .notNull()
    .references(() => tutorProfiles.userId, { onDelete: "restrict" });

export const tutorLanguages = pgTable(
  "tutor_languages",
  {
    tutorId: tutorId(),
    languageCode: text("language_code")
      .notNull()
      .references(() => languages.code, { onDelete: "restrict" }),
    use: languageUse("use").notNull(),
    proficiency: text("proficiency"),
    dialects: text("dialects")
      .array()
      .notNull()
      .default(sql`'{}'`),
    ...timestamps(),
  },
  (t) => [
    primaryKey({ columns: [t.tutorId, t.languageCode, t.use] }),
    index("tutor_languages_language_code_use_idx").on(t.languageCode, t.use),
  ],
).enableRLS();

export const tutorQualifications = pgTable(
  "tutor_qualifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tutorId: tutorId(),
    type: qualificationType("type").notNull(),
    title: text("title").notNull(),
    institution: text("institution").notNull(),
    startedOn: date("started_on"),
    completedOn: date("completed_on"),
    isPublic: boolean("is_public").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    index("tutor_qualifications_tutor_id_idx").on(t.tutorId),
    check("tutor_qualifications_dates_check", sql`${t.completedOn} >= ${t.startedOn}`),
  ],
).enableRLS();

export const tutorSpecializations = pgTable(
  "tutor_specializations",
  {
    tutorId: tutorId(),
    specializationId: uuid("specialization_id")
      .notNull()
      .references(() => specializations.id, { onDelete: "restrict" }),
    ...timestamps(),
  },
  (t) => [
    primaryKey({ columns: [t.tutorId, t.specializationId] }),
    index("tutor_specializations_specialization_id_idx").on(t.specializationId),
  ],
).enableRLS();

export const tutorServices = pgTable(
  "tutor_services",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tutorId: tutorId(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => serviceCategories.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    introduction: text("introduction"),
    currency: char("currency", { length: 3 }).notNull().default("USD"),
    isActive: boolean("is_active").notNull().default(false),
    archivedAt: instant("archived_at"),
    ...timestamps(),
  },
  (t) => [
    unique("tutor_services_id_tutor_id_unique").on(t.id, t.tutorId),
    index("tutor_services_tutor_id_idx").on(t.tutorId),
    index("tutor_services_category_id_idx").on(t.categoryId),
    index("tutor_services_listed_idx")
      .on(t.categoryId)
      .where(sql`${t.isActive} and ${t.archivedAt} is null`),
    check("tutor_services_currency_check", sql`${t.currency} ~ '^[A-Z]{3}$'`),
  ],
).enableRLS();

export const serviceDurations = pgTable(
  "service_durations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    serviceId: uuid("service_id")
      .notNull()
      .references(() => tutorServices.id, { onDelete: "restrict" }),
    durationMinutes: smallint("duration_minutes").notNull(),
    basePriceMinor: bigint("base_price_minor", { mode: "number" }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    unique("service_durations_service_id_duration_unique").on(t.serviceId, t.durationMinutes),
    unique("service_durations_id_service_id_unique").on(t.id, t.serviceId),
    check("service_durations_duration_check", sql`${t.durationMinutes} between 15 and 480`),
    check("service_durations_price_check", sql`${t.basePriceMinor} >= 0`),
  ],
).enableRLS();

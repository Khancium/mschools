import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { instant, timestamps } from "./columns.ts";
import { accountStatus, appRole } from "./enums.ts";
import { languages } from "./reference.ts";

/** The ID equals auth.users.id. No foreign key: this row outlives the Auth identity. */
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey(),
    email: text("email"),
    status: accountStatus("status").notNull().default("ACTIVE"),
    suspendedReason: text("suspended_reason"),
    lastSeenAt: instant("last_seen_at"),
    anonymizedAt: instant("anonymized_at"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("users_email_unique").on(sql`lower(${t.email})`),
    index("users_status_created_at_idx").on(t.status, t.createdAt),
    check("users_email_check", sql`${t.email} is not null or ${t.anonymizedAt} is not null`),
  ],
).enableRLS();

export const userProfiles = pgTable(
  "user_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "restrict" }),
    fullName: text("full_name").notNull(),
    countryCode: char("country_code", { length: 2 }),
    city: text("city"),
    phone: text("phone"),
    preferredLanguage: text("preferred_language")
      .notNull()
      .references(() => languages.code, { onDelete: "restrict" }),
    timeZone: text("time_zone").notNull(),
    avatarPath: text("avatar_path"),
    preferences: jsonb("preferences").notNull().default({}),
    ...timestamps(),
  },
  (t) => [index("user_profiles_preferred_language_idx").on(t.preferredLanguage)],
).enableRLS();

export const userRoles = pgTable(
  "user_roles",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    role: appRole("role").notNull(),
    grantedBy: uuid("granted_by").references(() => users.id, { onDelete: "restrict" }),
    grantedAt: instant("granted_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.role] }),
    index("user_roles_role_user_id_idx").on(t.role, t.userId),
    index("user_roles_granted_by_idx").on(t.grantedBy),
  ],
).enableRLS();

export const permissions = pgTable("permissions", {
  key: text("key").primaryKey(),
  description: text("description").notNull(),
  superAdminOnly: boolean("super_admin_only").notNull().default(false),
  ...timestamps(),
}).enableRLS();

export const rolePermissions = pgTable(
  "role_permissions",
  {
    role: appRole("role").notNull(),
    permissionKey: text("permission_key")
      .notNull()
      .references(() => permissions.key, { onDelete: "restrict" }),
  },
  (t) => [
    primaryKey({ columns: [t.role, t.permissionKey] }),
    index("role_permissions_permission_key_idx").on(t.permissionKey),
  ],
).enableRLS();

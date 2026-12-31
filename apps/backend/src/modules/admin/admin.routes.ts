import { ROLES } from "@mschools/constants";
import {
  auditLogs,
  type Database,
  platformSettings,
  tutorApplications,
  tutorProfiles,
  userProfiles,
  users,
} from "@mschools/database";
import type { AdminOverview, AuditEntry, PlatformSetting } from "@mschools/types";
import {
  auditListQuerySchema,
  PLATFORM_SETTINGS,
  type PlatformSettingKey,
} from "@mschools/validation";
import { and, asc, desc, eq, ilike } from "drizzle-orm";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { recordAudit } from "../../services/audit.js";
import { AppError, forbidden, notFound } from "../../utils/errors.js";
import { escapeLike } from "../../utils/sql.js";
import type { Account } from "../auth/auth.repository.js";

const overviewSchema = z.object({
  pendingApplications: z.number(),
  applicationsUnderReview: z.number(),
  activeUsers: z.number(),
  tutors: z.number(),
  suspendedUsers: z.number(),
}) satisfies z.ZodType<AdminOverview>;

const auditEntrySchema = z.object({
  id: z.number(),
  action: z.string(),
  actorName: z.string().nullable(),
  actorRoles: z.array(z.enum(ROLES)),
  resourceType: z.string(),
  resourceId: z.string(),
  isSensitive: z.boolean(),
  metadata: z.record(z.string(), z.unknown()),
  createdAt: z.iso.datetime(),
}) satisfies z.ZodType<AuditEntry>;

const settingSchema = z.object({
  key: z.string(),
  description: z.string(),
  value: z.number(),
  editable: z.boolean(),
}) satisfies z.ZodType<PlatformSetting>;

const shared = { tags: ["admin"], security: [{ bearerAuth: [] }] };
const isSuperAdmin = (account: Account) => account.roles.includes("SUPER_ADMIN");

export const adminRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  const toSetting = (row: typeof platformSettings.$inferSelect, account: Account) => ({
    key: row.key,
    description: row.description,
    value: row.value as number,
    editable: row.adminEditable || isSuperAdmin(account),
  });

  app.get(
    "/admin/overview",
    {
      onRequest: [app.authenticate, requirePermission("report.view")],
      schema: {
        ...shared,
        summary: "Counts for the admin dashboard",
        response: { 200: z.object({ data: overviewSchema }) },
      },
    },
    async () => {
      const [pendingApplications, applicationsUnderReview, activeUsers, tutors, suspendedUsers] =
        await Promise.all([
          db.$count(tutorApplications, eq(tutorApplications.status, "PENDING")),
          db.$count(tutorApplications, eq(tutorApplications.status, "UNDER_REVIEW")),
          db.$count(users, eq(users.status, "ACTIVE")),
          db.$count(tutorProfiles, eq(tutorProfiles.status, "ACTIVE")),
          db.$count(users, eq(users.status, "SUSPENDED")),
        ]);
      return {
        data: { pendingApplications, applicationsUnderReview, activeUsers, tutors, suspendedUsers },
      };
    },
  );

  app.get(
    "/admin/audit-logs",
    {
      onRequest: [app.authenticate, requirePermission("audit.view")],
      schema: {
        ...shared,
        summary: "Audit history. Sensitive entries are included for superadmins only",
        querystring: auditListQuerySchema,
        response: {
          200: z.object({
            data: z.array(auditEntrySchema),
            meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number() }),
          }),
        },
      },
    },
    async (request) => {
      const { page, pageSize, action } = request.query;
      const where = and(
        isSuperAdmin(currentAccount(request)) ? undefined : eq(auditLogs.isSensitive, false),
        action ? ilike(auditLogs.action, `%${escapeLike(action)}%`) : undefined,
      );
      const [rows, total] = await Promise.all([
        db
          .select({ entry: auditLogs, actorName: userProfiles.fullName })
          .from(auditLogs)
          .leftJoin(userProfiles, eq(userProfiles.userId, auditLogs.actorId))
          .where(where)
          .orderBy(desc(auditLogs.id))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.$count(auditLogs, where),
      ]);
      return {
        data: rows.map(({ entry, actorName }) => ({
          ...entry,
          actorName,
          metadata: entry.metadata as Record<string, unknown>,
          createdAt: entry.createdAt.toISOString(),
        })),
        meta: { page, pageSize, total },
      };
    },
  );

  const settingsAccess = [app.authenticate, requirePermission("settings.manage")];

  app.get(
    "/admin/settings",
    {
      onRequest: settingsAccess,
      schema: {
        ...shared,
        summary: "Platform settings",
        response: { 200: z.object({ data: z.array(settingSchema) }) },
      },
    },
    async (request) => {
      const rows = await db.select().from(platformSettings).orderBy(asc(platformSettings.key));
      return { data: rows.map((row) => toSetting(row, currentAccount(request))) };
    },
  );

  app.put(
    "/admin/settings/:key",
    {
      onRequest: settingsAccess,
      schema: {
        ...shared,
        summary: "Change a platform setting",
        params: z.object({ key: z.string().max(100) }),
        body: z.strictObject({ value: z.number() }),
        response: { 200: z.object({ data: settingSchema }) },
      },
    },
    async (request) => {
      const { key } = request.params;
      const account = currentAccount(request);
      const data = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(platformSettings)
          .where(eq(platformSettings.key, key))
          .for("update");
        if (!row || !Object.hasOwn(PLATFORM_SETTINGS, key)) throw notFound("Setting not found");
        if (!toSetting(row, account).editable) throw forbidden();

        const parsed = PLATFORM_SETTINGS[key as PlatformSettingKey].safeParse(request.body.value);
        if (!parsed.success) {
          throw new AppError(400, "VALIDATION_ERROR", "The request is invalid", [
            { location: "body", path: "/value", message: parsed.error.issues[0]!.message },
          ]);
        }
        const [saved] = await tx
          .update(platformSettings)
          .set({ value: parsed.data, updatedBy: account.id })
          .where(eq(platformSettings.key, key))
          .returning();
        await recordAudit(tx, request, {
          action: "settings.update",
          resourceType: "platform_setting",
          resourceId: key,
          metadata: { from: row.value, to: parsed.data },
        });
        return toSetting(saved!, account);
      });
      return { data };
    },
  );
};

import { NOTIFICATION_RESOURCE_PATHS, type NotificationResourceType } from "@mschools/constants";
import { type Database, notifications, userProfiles, userRoles, users } from "@mschools/database";
import type { Notification } from "@mschools/types";
import {
  announcementSchema,
  emailPreferencesSchema,
  notificationListQuerySchema,
  uuidSchema,
} from "@mschools/validation";
import { and, desc, eq, exists, isNull, sql } from "drizzle-orm";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";
import { requireRole } from "../../middleware/authorize.js";
import { recordAudit } from "../../services/audit.js";
import { notFound } from "../../utils/errors.js";
import { getEmailPreferences, type NotificationData, notify } from "./notify.js";

const notificationSchema = z.object({
  id: z.uuid(),
  type: z.string(),
  title: z.string(),
  body: z.string(),
  resource: z
    .object({
      type: z.enum(Object.keys(NOTIFICATION_RESOURCE_PATHS) as [NotificationResourceType]),
      id: z.string(),
    })
    .nullable(),
  readAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
}) satisfies z.ZodType<Notification>;

export const notificationRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  const onRequest = app.authenticate;
  const shared = { tags: ["notifications"], security: [{ bearerAuth: [] }] };

  app.get(
    "/notifications",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "The caller's notifications, newest first",
        querystring: notificationListQuerySchema,
        response: {
          200: z.object({
            data: z.array(notificationSchema),
            meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number() }),
          }),
        },
      },
    },
    async (request) => {
      const { page, pageSize, filter } = request.query;
      const where = and(
        eq(notifications.userId, currentAccount(request).id),
        filter === "unread" ? isNull(notifications.readAt) : undefined,
      );
      const [rows, total] = await Promise.all([
        db
          .select()
          .from(notifications)
          .where(where)
          .orderBy(desc(notifications.createdAt), desc(notifications.id))
          .limit(pageSize)
          .offset((page - 1) * pageSize),
        db.$count(notifications, where),
      ]);
      return {
        data: rows.map(({ id, type, title, body, data, readAt, createdAt }) => ({
          id,
          type,
          title,
          body,
          resource: (data as NotificationData).resource ?? null,
          readAt: readAt?.toISOString() ?? null,
          createdAt: createdAt.toISOString(),
        })),
        meta: { page, pageSize, total },
      };
    },
  );

  const done = { 204: z.undefined() };

  app.post(
    "/notifications/:id/read",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Mark a notification as read",
        params: z.object({ id: uuidSchema }),
        response: done,
      },
    },
    async (request, reply) => {
      const updated = await db
        .update(notifications)
        .set({ readAt: sql`coalesce(${notifications.readAt}, now())` })
        .where(
          and(
            eq(notifications.id, request.params.id),
            eq(notifications.userId, currentAccount(request).id),
          ),
        )
        .returning({ id: notifications.id });
      if (updated.length === 0) throw notFound("Notification not found");
      return reply.status(204).send();
    },
  );

  app.post(
    "/notifications/read-all",
    {
      onRequest,
      schema: { ...shared, summary: "Mark all notifications as read", response: done },
    },
    async (request, reply) => {
      await db
        .update(notifications)
        .set({ readAt: new Date() })
        .where(
          and(eq(notifications.userId, currentAccount(request).id), isNull(notifications.readAt)),
        );
      return reply.status(204).send();
    },
  );

  const preferences = { 200: z.object({ data: emailPreferencesSchema }) };

  app.get(
    "/notifications/preferences",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Which optional emails the caller receives",
        response: preferences,
      },
    },
    async (request) => ({ data: await getEmailPreferences(db, currentAccount(request).id) }),
  );

  app.put(
    "/notifications/preferences",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Choose which optional emails to receive",
        body: emailPreferencesSchema,
        response: preferences,
      },
    },
    async (request) => {
      const email = JSON.stringify({ email: request.body });
      const { id } = currentAccount(request);
      await db
        .update(userProfiles)
        .set({ preferences: sql`${userProfiles.preferences} || ${email}::jsonb` })
        .where(eq(userProfiles.userId, id));
      return { data: await getEmailPreferences(db, id) };
    },
  );

  app.post(
    "/admin/announcements",
    {
      onRequest: [app.authenticate, requireRole("ADMIN", "SUPER_ADMIN")],
      schema: {
        ...shared,
        summary: "Notify all active users or all tutors",
        body: announcementSchema,
        response: { 200: z.object({ data: z.object({ recipients: z.number() }) }) },
      },
    },
    async (request) => {
      const { title, body, audience, sendEmail } = request.body;
      const recipients = await db.transaction(async (tx) => {
        const isTutor = exists(
          tx
            .select({ one: sql`1` })
            .from(userRoles)
            .where(and(eq(userRoles.userId, users.id), eq(userRoles.role, "TUTOR"))),
        );
        const rows = await tx
          .select({ id: users.id })
          .from(users)
          .where(and(eq(users.status, "ACTIVE"), audience === "TUTORS" ? isTutor : undefined));
        await notify(
          tx,
          rows.map(({ id }) => id),
          { type: "announcement", title, body, ...(sendEmail && { email: "announcements" }) },
        );
        await recordAudit(tx, request, {
          action: "announcement.send",
          resourceType: "announcement",
          resourceId: request.id,
          metadata: { title, audience, sendEmail, recipients: rows.length },
        });
        return rows.length;
      });
      return { data: { recipients } };
    },
  );
};

import { ACCOUNT_STATUSES, ADMIN_ROLES, ROLES } from "@mschools/constants";
import type { Database } from "@mschools/database";
import type { UserDetail, UserSummary } from "@mschools/types";
import { suspendUserSchema, userListQuerySchema, uuidSchema } from "@mschools/validation";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { requirePermission } from "../../middleware/authorize.js";
import { notFound } from "../../utils/errors.js";
import {
  grantAdminRole,
  reactivateUser,
  revokeAdminRole,
  suspendUser,
} from "./admin-users.service.js";
import { findUserDetail, listUsers } from "./users.repository.js";

const summarySchema = z.object({
  id: z.uuid(),
  email: z.string().nullable(),
  fullName: z.string(),
  status: z.enum(ACCOUNT_STATUSES),
  roles: z.array(z.enum(ROLES)),
  createdAt: z.iso.datetime(),
}) satisfies z.ZodType<UserSummary>;

const detailSchema = summarySchema.extend({
  countryCode: z.string().nullable(),
  timeZone: z.string(),
  suspendedReason: z.string().nullable(),
}) satisfies z.ZodType<UserDetail>;

const detailResponse = { 200: z.object({ data: detailSchema }) };
const idParams = z.object({ id: uuidSchema });
const roleParams = idParams.extend({ role: z.enum(ADMIN_ROLES) });
const security = [{ bearerAuth: [] }];

export const adminUserRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  const admin = [app.authenticate, requirePermission("user.manage")];
  const superAdmin = [app.authenticate, requirePermission("admin.manage")];

  app.get(
    "/admin/users",
    {
      onRequest: admin,
      schema: {
        tags: ["admin"],
        summary: "Search and filter users",
        security,
        querystring: userListQuerySchema,
        response: {
          200: z.object({
            data: z.array(summarySchema),
            meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number() }),
          }),
        },
      },
    },
    async ({ query }) => {
      const result = await listUsers(db, query);
      const { page, pageSize } = query;
      return { data: result.users, meta: { page, pageSize, total: result.total } };
    },
  );

  app.get(
    "/admin/users/:id",
    {
      onRequest: admin,
      schema: {
        tags: ["admin"],
        summary: "One user",
        security,
        params: idParams,
        response: detailResponse,
      },
    },
    async ({ params }) => {
      const user = await findUserDetail(db, params.id);
      if (!user) throw notFound("User not found");
      return { data: user };
    },
  );

  app.post(
    "/admin/users/:id/suspend",
    {
      onRequest: admin,
      schema: {
        tags: ["admin"],
        summary: "Suspend an account",
        security,
        params: idParams,
        body: suspendUserSchema,
        response: detailResponse,
      },
    },
    async (request) => ({
      data: await suspendUser(db, request, request.params.id, request.body.reason),
    }),
  );

  app.post(
    "/admin/users/:id/reactivate",
    {
      onRequest: admin,
      schema: {
        tags: ["admin"],
        summary: "Reactivate a suspended account",
        security,
        params: idParams,
        response: detailResponse,
      },
    },
    async (request) => ({ data: await reactivateUser(db, request, request.params.id) }),
  );

  app.put(
    "/superadmin/users/:id/roles/:role",
    {
      onRequest: superAdmin,
      schema: {
        tags: ["superadmin"],
        summary: "Grant an administrative role",
        security,
        params: roleParams,
        response: detailResponse,
      },
    },
    async (request) => ({
      data: await grantAdminRole(db, request, request.params.id, request.params.role),
    }),
  );

  app.delete(
    "/superadmin/users/:id/roles/:role",
    {
      onRequest: superAdmin,
      schema: {
        tags: ["superadmin"],
        summary: "Revoke an administrative role",
        security,
        params: roleParams,
        response: detailResponse,
      },
    },
    async (request) => ({
      data: await revokeAdminRole(db, request, request.params.id, request.params.role),
    }),
  );
};

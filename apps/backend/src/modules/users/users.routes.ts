import type { Database } from "@mschools/database";
import type { UserOverview } from "@mschools/types";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import type { FileStorage } from "../../services/file-storage.js";
import type { DeleteIdentity } from "../../services/supabase-admin.js";
import { deleteOwnAccount } from "./account-deletion.js";
import { getOverview } from "./users.repository.js";

const overviewSchema = z.object({
  upcomingBookings: z.number(),
  activeEnrollments: z.number(),
  unreadNotifications: z.number(),
}) satisfies z.ZodType<UserOverview>;

interface Options {
  db: Database;
  deleteIdentity: DeleteIdentity;
  storage: FileStorage;
}

export const userRoutes: FastifyPluginAsyncZod<Options> = async (
  app,
  { db, deleteIdentity, storage },
) => {
  const onRequest = [app.authenticate, requirePermission("profile.manage")];
  const shared = { tags: ["users"], security: [{ bearerAuth: [] }] };

  app.get(
    "/users/me/overview",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Counts for the user dashboard",
        response: { 200: z.object({ data: overviewSchema }) },
      },
    },
    async (request) => ({ data: await getOverview(db, currentAccount(request).id) }),
  );

  app.delete(
    "/users/me",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Permanently delete the signed-in account and erase its personal data",
        response: { 204: z.undefined() },
      },
    },
    async (request, reply) => {
      await deleteOwnAccount(db, request, deleteIdentity, storage);
      return reply.status(204).send();
    },
  );
};

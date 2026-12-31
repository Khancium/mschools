import { ROLES } from "@mschools/constants";
import type { Database } from "@mschools/database";
import type { CurrentAccount } from "@mschools/types";
import { registerAccountSchema } from "@mschools/validation";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount, currentIdentity } from "../../middleware/authenticate.js";
import { registerAccount } from "./auth.service.js";

const currentAccountSchema = z.object({
  id: z.uuid(),
  email: z.string().nullable(),
  roles: z.array(z.enum(ROLES)),
  permissions: z.array(z.string()),
}) satisfies z.ZodType<CurrentAccount>;

const security = [{ bearerAuth: [] }];

export const authRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.post(
    "/auth/register",
    {
      onRequest: app.identify,
      schema: {
        tags: ["auth"],
        summary: "Create the mschools account for a signed-in Supabase identity",
        security,
        body: registerAccountSchema,
        response: { 201: z.object({ data: currentAccountSchema }) },
      },
    },
    async (request, reply) => {
      const account = await registerAccount(db, currentIdentity(request), request.body);
      return reply.status(201).send({ data: account });
    },
  );

  app.get(
    "/auth/me",
    {
      onRequest: app.authenticate,
      schema: {
        tags: ["auth"],
        summary: "The signed-in account with its roles and permissions",
        security,
        response: { 200: z.object({ data: currentAccountSchema }) },
      },
    },
    async (request) => ({ data: currentAccount(request) }),
  );
};

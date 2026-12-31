import { ROLES } from "@mschools/constants";
import type { CurrentAccount } from "@mschools/types";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";

const currentAccountSchema = z.object({
  id: z.uuid(),
  email: z.string().nullable(),
  roles: z.array(z.enum(ROLES)),
  permissions: z.array(z.string()),
}) satisfies z.ZodType<CurrentAccount>;

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/auth/me",
    {
      onRequest: app.authenticate,
      schema: {
        tags: ["auth"],
        summary: "The signed-in account with its roles and permissions",
        security: [{ bearerAuth: [] }],
        response: { 200: z.object({ data: currentAccountSchema }) },
      },
    },
    async (request) => ({ data: currentAccount(request) }),
  );
};

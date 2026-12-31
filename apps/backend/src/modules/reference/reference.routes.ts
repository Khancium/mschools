import type { Database } from "@mschools/database";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { listLanguages } from "./reference.repository.js";

export const referenceRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.get(
    "/languages",
    {
      schema: {
        tags: ["reference"],
        summary: "Languages that users can choose",
        response: {
          200: z.object({ data: z.array(z.object({ code: z.string(), name: z.string() })) }),
        },
      },
    },
    async () => ({ data: await listLanguages(db) }),
  );
};

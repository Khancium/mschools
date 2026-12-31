import type { Database } from "@mschools/database";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  listLanguages,
  listServiceCategories,
  listSpecializations,
} from "./reference.repository.js";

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

  app.get(
    "/specializations",
    {
      schema: {
        tags: ["reference"],
        summary: "Teaching specializations that applicants can choose",
        response: {
          200: z.object({ data: z.array(z.object({ id: z.uuid(), name: z.string() })) }),
        },
      },
    },
    async () => ({ data: await listSpecializations(db) }),
  );

  app.get(
    "/service-categories",
    {
      schema: {
        tags: ["reference"],
        summary: "Categories of tutoring services",
        response: {
          200: z.object({ data: z.array(z.object({ id: z.uuid(), name: z.string() })) }),
        },
      },
    },
    async () => ({ data: await listServiceCategories(db) }),
  );
};

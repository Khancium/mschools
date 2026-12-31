import type { Database } from "@mschools/database";
import { sql } from "drizzle-orm";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { AppError } from "../../utils/errors.js";

const response = { 200: z.object({ data: z.object({ status: z.literal("ok") }) }) };
const ok = { data: { status: "ok" as const } };

export const healthRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  app.get(
    "/health",
    { schema: { tags: ["health"], summary: "The process is running", response } },
    async () => ok,
  );

  app.get(
    "/health/ready",
    { schema: { tags: ["health"], summary: "The database is reachable", response } },
    async (request) => {
      try {
        await db.execute(sql`select 1`);
      } catch (error) {
        request.log.error({ err: error }, "Database check failed");
        throw new AppError(503, "NOT_READY", "The service is not ready");
      }
      return ok;
    },
  );
};

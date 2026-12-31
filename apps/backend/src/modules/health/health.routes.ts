import type { ApiSuccess, HealthStatus } from "@mschools/types";
import type { FastifyPluginAsync } from "fastify";

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get("/health", async (): Promise<ApiSuccess<HealthStatus>> => ({ data: { status: "ok" } }));
};

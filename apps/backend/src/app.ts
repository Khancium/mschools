import { API_PREFIX } from "@mschools/constants";
import Fastify, { type FastifyServerOptions } from "fastify";
import { healthRoutes } from "./modules/health/health.routes.js";

export function buildApp(options: FastifyServerOptions = {}) {
  const app = Fastify(options);
  app.register(healthRoutes, { prefix: API_PREFIX });
  return app;
}

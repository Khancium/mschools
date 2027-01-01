import rateLimit from "@fastify/rate-limit";
import type { FastifyInstance } from "fastify";
import { AppError } from "../utils/errors.js";

/** Applies to every answer of the API, including errors. */
export function addSecurityHeaders(app: FastifyInstance) {
  app.addHook("onRequest", async (_request, reply) => {
    reply.headers({
      // Answers are data for programs. A browser must never show or keep them as a page.
      "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "cache-control": "no-store",
      "strict-transport-security": "max-age=31536000",
    });
  });
}

/**
 * Stops floods from one address. Counted by each process. The limit is generous, because
 * a school shares one address, and so do the public pages that the web server renders.
 */
export function limitRequests(app: FastifyInstance, perMinute: number) {
  app.register(rateLimit, {
    global: false,
    max: perMinute,
    timeWindow: "1 minute",
    allowList: (request) => request.url.startsWith("/api/v1/health"),
    errorResponseBuilder: () =>
      new AppError(429, "RATE_LIMITED", "Too many requests. Wait a minute and try again"),
  });
  // The plugin's own hook runs after the sign-in check of a route, which would leave
  // requests with wrong tokens unlimited.
  app.after(() => app.addHook("onRequest", app.rateLimit()));
}

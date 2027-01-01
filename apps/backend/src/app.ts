import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import { API_PREFIX } from "@mschools/constants";
import type { Database } from "@mschools/database";
import Fastify, { type FastifyServerOptions } from "fastify";
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { createAuthenticate, createIdentify } from "./middleware/authenticate.js";
import { registerErrorHandling } from "./middleware/error-handler.js";
import { addSecurityHeaders, limitRequests } from "./middleware/protection.js";
import { adminRoutes } from "./modules/admin/admin.routes.js";
import { adminApplicationRoutes } from "./modules/applications/admin-applications.routes.js";
import { applicationRoutes } from "./modules/applications/applications.routes.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import type { VerifyToken } from "./modules/auth/token-verifier.js";
import { healthRoutes } from "./modules/health/health.routes.js";
import { profileRoutes } from "./modules/profiles/profiles.routes.js";
import { referenceRoutes } from "./modules/reference/reference.routes.js";
import { availabilityRoutes } from "./modules/availability/availability.routes.js";
import { bookingRoutes } from "./modules/bookings/bookings.routes.js";
import { courseEditingRoutes } from "./modules/courses/course-editing.routes.js";
import { courseRoutes } from "./modules/courses/courses.routes.js";
import { learningRoutes } from "./modules/courses/learning.routes.js";
import { notificationRoutes } from "./modules/notifications/notifications.routes.js";
import { serviceRoutes } from "./modules/services/services.routes.js";
import { tutorRoutes } from "./modules/tutors/tutors.routes.js";
import { adminUserRoutes } from "./modules/users/admin-users.routes.js";
import { userRoutes } from "./modules/users/users.routes.js";
import type { ErrorReporter } from "./services/error-reporting.js";
import type { FileStorage } from "./services/file-storage.js";
import type { DeleteIdentity } from "./services/supabase-admin.js";

export interface AppDependencies {
  db: Database;
  verifyToken: VerifyToken;
  deleteIdentity: DeleteIdentity;
  storage: FileStorage;
  /** Browser origin allowed to call the API. */
  webOrigin: string;
  /** For unexpected errors, next to the log. */
  reporter?: ErrorReporter | undefined;
  /** Proxies in front of the backend. Their headers then give the address of the client. */
  trustedProxies?: number;
  /** From one address. Leave out for no limit. */
  requestsPerMinute?: number;
  logger?: FastifyServerOptions["logger"];
}

export function buildApp({
  db,
  verifyToken,
  deleteIdentity,
  storage,
  webOrigin,
  reporter,
  trustedProxies = 0,
  requestsPerMinute,
  logger = false,
}: AppDependencies) {
  const app = Fastify({
    logger,
    // Counted from the backend outwards. What clients claim beyond that is ignored.
    trustProxy: (_address, hop) => hop < trustedProxies,
    // Slow senders cannot hold a connection forever. Uploads take up to 20 MB.
    requestTimeout: 120_000,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app, reporter);
  addSecurityHeaders(app);

  app.decorateRequest("identity", null);
  app.decorateRequest("account", null);
  app.decorate("identify", createIdentify(verifyToken));
  app.decorate("authenticate", createAuthenticate(db, verifyToken));

  app.register(cors, {
    origin: webOrigin,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["authorization", "content-type"],
  });
  if (requestsPerMinute) limitRequests(app, requestsPerMinute);
  app.register(swagger, {
    openapi: {
      info: { title: "mschools API", version: "1.0.0" },
      components: {
        securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
      },
    },
    transform: jsonSchemaTransform,
  });

  app.register(
    async (api) => {
      api.get("/openapi.json", { schema: { hide: true } }, async () => app.swagger());
      api.register(healthRoutes, { db });
      api.register(referenceRoutes, { db });
      api.register(authRoutes, { db });
      api.register(profileRoutes, { db, storage });
      api.register(userRoutes, { db, deleteIdentity, storage });
      api.register(applicationRoutes, { db, storage });
      api.register(tutorRoutes, { db, storage });
      api.register(serviceRoutes, { db });
      api.register(availabilityRoutes, { db });
      api.register(bookingRoutes, { db });
      api.register(courseRoutes, { db, storage });
      api.register(courseEditingRoutes, { db, storage });
      api.register(learningRoutes, { db, storage });
      api.register(notificationRoutes, { db });
      api.register(adminRoutes, { db });
      api.register(adminApplicationRoutes, { db, storage });
      api.register(adminUserRoutes, { db });
    },
    { prefix: API_PREFIX },
  );

  return app;
}

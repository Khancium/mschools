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
import { aiRoutes } from "./modules/ai/ai.routes.js";
import { serviceRoutes } from "./modules/services/services.routes.js";
import { tutorRoutes } from "./modules/tutors/tutors.routes.js";
import { adminUserRoutes } from "./modules/users/admin-users.routes.js";
import { userRoutes } from "./modules/users/users.routes.js";
import type { AiClient } from "./services/ai.js";
import type { FileStorage } from "./services/file-storage.js";
import type { DeleteIdentity } from "./services/supabase-admin.js";

export interface AppDependencies {
  db: Database;
  verifyToken: VerifyToken;
  deleteIdentity: DeleteIdentity;
  storage: FileStorage;
  /** Leave out or pass null while no AI service is configured. */
  ai?: AiClient | null;
  /** Browser origin allowed to call the API. */
  webOrigin: string;
  logger?: FastifyServerOptions["logger"];
}

export function buildApp({
  db,
  verifyToken,
  deleteIdentity,
  storage,
  ai = null,
  webOrigin,
  logger = false,
}: AppDependencies) {
  const app = Fastify({ logger }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);

  app.decorateRequest("identity", null);
  app.decorateRequest("account", null);
  app.decorate("identify", createIdentify(verifyToken));
  app.decorate("authenticate", createAuthenticate(db, verifyToken));

  app.register(cors, {
    origin: webOrigin,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["authorization", "content-type"],
  });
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
      api.register(aiRoutes, { db, storage, ai });
      api.register(adminRoutes, { db });
      api.register(adminApplicationRoutes, { db, storage });
      api.register(adminUserRoutes, { db });
    },
    { prefix: API_PREFIX },
  );

  return app;
}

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
import { createAuthenticate } from "./middleware/authenticate.js";
import { registerErrorHandling } from "./middleware/error-handler.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import type { VerifyToken } from "./modules/auth/token-verifier.js";
import { healthRoutes } from "./modules/health/health.routes.js";

export interface AppDependencies {
  db: Database;
  verifyToken: VerifyToken;
  /** Browser origin allowed to call the API. */
  webOrigin: string;
  logger?: FastifyServerOptions["logger"];
}

export function buildApp({ db, verifyToken, webOrigin, logger = false }: AppDependencies) {
  const app = Fastify({ logger }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registerErrorHandling(app);

  app.decorateRequest("account", null);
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
      api.register(authRoutes);
    },
    { prefix: API_PREFIX },
  );

  return app;
}

import { createDatabase } from "@mschools/database";
import type { FastifyRequest } from "fastify";
import { buildApp } from "./app.js";
import { loadEnv } from "./env.js";
import { createTokenVerifier } from "./modules/auth/token-verifier.js";
import { startWorker } from "./modules/notifications/worker.js";
import { createWebhookSender, setAutomationEnabled } from "./services/automation.js";
import { createErrorReporter, serializeError } from "./services/error-reporting.js";
import { createResendMailer } from "./services/mailer.js";
import { createSupabaseStorage } from "./services/file-storage.js";
import { createIdentityDeleter } from "./services/supabase-admin.js";

const env = loadEnv();
const { db, close } = createDatabase(env.DATABASE_URL);
const reporter = env.SENTRY_DSN ? createErrorReporter(env.SENTRY_DSN, env.NODE_ENV) : undefined;
const app = buildApp({
  db,
  verifyToken: createTokenVerifier(env.SUPABASE_URL),
  deleteIdentity: createIdentityDeleter(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY),
  storage: createSupabaseStorage(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY),
  webOrigin: env.APP_URL,
  reporter,
  trustedProxies: env.TRUSTED_PROXIES,
  requestsPerMinute: env.REQUESTS_PER_MINUTE,
  logger: {
    level: env.LOG_LEVEL,
    serializers: {
      err: serializeError,
      // Searches can contain names and email addresses, so the query is left out.
      req: ({ method, url, ip }: FastifyRequest) => ({ method, path: url.split("?")[0], ip }),
    },
  },
});
const { RESEND_API_KEY, EMAIL_FROM, N8N_WEBHOOK_URL, N8N_WEBHOOK_SECRET } = env;
const sendAutomationEvent =
  N8N_WEBHOOK_URL && N8N_WEBHOOK_SECRET
    ? createWebhookSender(N8N_WEBHOOK_URL, N8N_WEBHOOK_SECRET)
    : null;
setAutomationEnabled(sendAutomationEvent !== null);
const stopWorker = startWorker({
  db,
  log: app.log,
  reporter,
  webOrigin: env.APP_URL,
  sendEmail: RESEND_API_KEY && EMAIL_FROM ? createResendMailer(RESEND_API_KEY, EMAIL_FROM) : null,
  sendAutomationEvent,
});
app.addHook("onClose", async () => {
  await stopWorker();
  await close();
  await reporter?.close();
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void app.close());
}

// Without this, Node.js prints the whole error, including the values of a failed query.
for (const event of ["uncaughtException", "unhandledRejection"] as const) {
  process.once(event, (error: unknown) => {
    app.log.fatal({ err: error }, "The backend crashed");
    reporter?.report(error, { route: event });
    process.exitCode = 1;
    void (reporter?.close() ?? Promise.resolve()).finally(() => process.exit());
  });
}

await app.listen({ host: env.API_HOST, port: env.API_PORT });

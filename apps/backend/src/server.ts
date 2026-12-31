import { createDatabase } from "@mschools/database";
import { buildApp } from "./app.js";
import { loadEnv } from "./env.js";
import { createTokenVerifier } from "./modules/auth/token-verifier.js";
import { startWorker } from "./modules/notifications/worker.js";
import { createClaudeClient } from "./services/ai.js";
import { createWebhookSender, setAutomationEnabled } from "./services/automation.js";
import { createResendMailer } from "./services/mailer.js";
import { createSupabaseStorage } from "./services/file-storage.js";
import { createIdentityDeleter } from "./services/supabase-admin.js";

const env = loadEnv();
const { db, close } = createDatabase(env.DATABASE_URL);
const app = buildApp({
  db,
  verifyToken: createTokenVerifier(env.SUPABASE_URL),
  deleteIdentity: createIdentityDeleter(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY),
  storage: createSupabaseStorage(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY),
  ai: env.AI_PROVIDER_API_KEY ? createClaudeClient(env.AI_PROVIDER_API_KEY, env.AI_MODEL) : null,
  webOrigin: env.APP_URL,
  logger: { level: env.LOG_LEVEL },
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
  webOrigin: env.APP_URL,
  sendEmail: RESEND_API_KEY && EMAIL_FROM ? createResendMailer(RESEND_API_KEY, EMAIL_FROM) : null,
  sendAutomationEvent,
});
app.addHook("onClose", async () => {
  await stopWorker();
  await close();
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void app.close());
}

await app.listen({ host: env.API_HOST, port: env.API_PORT });

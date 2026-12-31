import { createDatabase } from "@mschools/database";
import { buildApp } from "./app.js";
import { loadEnv } from "./env.js";
import { createTokenVerifier } from "./modules/auth/token-verifier.js";

const env = loadEnv();
const { db, close } = createDatabase(env.DATABASE_URL);
const app = buildApp({
  db,
  verifyToken: createTokenVerifier(env.SUPABASE_URL),
  webOrigin: env.APP_URL,
  logger: { level: env.LOG_LEVEL },
});
app.addHook("onClose", close);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void app.close());
}

await app.listen({ host: env.API_HOST, port: env.API_PORT });

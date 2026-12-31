import { createDatabase } from "@mschools/database";
import { buildApp } from "./app.js";
import { loadEnv } from "./env.js";
import { createTokenVerifier } from "./modules/auth/token-verifier.js";
import { createSupabaseStorage } from "./services/file-storage.js";
import { createIdentityDeleter } from "./services/supabase-admin.js";

const env = loadEnv();
const { db, close } = createDatabase(env.DATABASE_URL);
const app = buildApp({
  db,
  verifyToken: createTokenVerifier(env.SUPABASE_URL),
  deleteIdentity: createIdentityDeleter(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY),
  storage: createSupabaseStorage(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY),
  webOrigin: env.APP_URL,
  logger: { level: env.LOG_LEVEL },
});
app.addHook("onClose", close);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void app.close());
}

await app.listen({ host: env.API_HOST, port: env.API_PORT });

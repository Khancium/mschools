import { BUCKETS, createSupabaseStorage } from "../src/services/file-storage.js";

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set");
}
await createSupabaseStorage(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY).ensureBuckets();
console.log(`Private buckets ready: ${Object.keys(BUCKETS).join(", ")}`);

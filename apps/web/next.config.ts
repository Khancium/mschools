import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// The monorepo keeps one .env at its root; Next.js only looks in this folder.
const root = path.resolve(import.meta.dirname, "../..");
const envFile = path.join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

/** The publishable key is sent to browsers. A secret key here would expose all data. */
function publishableKey(): string {
  const key = process.env.SUPABASE_ANON_KEY ?? "";
  const role = key.startsWith("eyJ")
    ? JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString()).role
    : undefined;
  if (key.startsWith("sb_secret_") || role === "service_role") {
    throw new Error("SUPABASE_ANON_KEY contains a secret key. Use the publishable key instead");
  }
  return key;
}

const nextConfig: NextConfig = {
  // The browser tests build separately, with their own addresses.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  turbopack: { root },
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_KEY: publishableKey(),
  },
};

export default nextConfig;

import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants.js";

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

const { NEXT_PUBLIC_API_URL, SUPABASE_URL, NEXT_PUBLIC_SENTRY_DSN, APP_URL } = process.env;

/**
 * These values are fixed during the build, so a mistake would reach every visitor. Only a
 * build for this computer, where APP_URL is a local address, may use others.
 */
function checkPublicValues() {
  if (APP_URL && ["localhost", "127.0.0.1"].includes(new URL(APP_URL).hostname)) return;
  for (const [name, value] of Object.entries({ NEXT_PUBLIC_API_URL, SUPABASE_URL })) {
    if (!value?.startsWith("https://")) {
      throw new Error(`${name} must be an https address. For a local build, copy .env.example`);
    }
  }
  if (!publishableKey()) throw new Error("SUPABASE_ANON_KEY is not set");
}

const originOf = (url: string | undefined) => (url ? new URL(url).origin : "");
const supabase = originOf(SUPABASE_URL);
const api = originOf(NEXT_PUBLIC_API_URL || "http://localhost:4000");

/** What a page may load. Limits the damage of injected content. */
const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js adds inline scripts to static pages. Development also needs eval.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Pictures and recordings come from signed links to the private storage.
  `img-src 'self' blob: data: ${supabase}`,
  `media-src 'self' blob: ${supabase}`,
  `connect-src 'self' ${api} ${supabase} ${originOf(NEXT_PUBLIC_SENTRY_DSN)}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // Browsers ignore this on http, so it does not affect development.
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        // A later video service needs the camera and microphone here.
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      ],
    },
  ],
  // The browser tests build separately, with their own addresses.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  turbopack: { root },
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_KEY: publishableKey(),
  },
};

export default function config(phase: string) {
  if (phase === PHASE_PRODUCTION_BUILD) checkPublicValues();
  return nextConfig;
}

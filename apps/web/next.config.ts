import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// The monorepo keeps one .env at its root; Next.js only looks in this folder.
const root = path.resolve(import.meta.dirname, "../..");
const envFile = path.join(root, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const nextConfig: NextConfig = {
  turbopack: { root },
};

export default nextConfig;

import { configDefaults, defineConfig } from "vitest/config";

// Database tests need a local PostgreSQL server and run with "pnpm db:test".
export default defineConfig(({ mode }) => ({
  test:
    mode === "database"
      ? { include: ["tests/**/*.db.test.ts"] }
      : { exclude: [...configDefaults.exclude, "**/*.db.test.ts"] },
}));

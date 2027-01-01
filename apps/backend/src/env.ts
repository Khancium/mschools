import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_HOST: z.string().default("127.0.0.1"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  /** Proxies of the host that add the client address. 1 on Railway, 0 without a proxy. */
  TRUSTED_PROXIES: z.coerce.number().int().min(0).max(5).default(0),
  /** From one address, counted by each process. */
  REQUESTS_PER_MINUTE: z.coerce.number().int().min(10).default(600),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  /** Browser origin allowed to call the API. Native applications send no origin. */
  APP_URL: z.url().transform((url) => new URL(url).origin),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  SUPABASE_URL: z.url().transform((url) => new URL(url).origin),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  /** Without a key, notifications appear in the app only. */
  RESEND_API_KEY: z.string().min(10).optional(),
  /** Such as "mschools <hello@example.com>", with a domain that is verified in Resend. */
  EMAIL_FROM: z.string().min(5).optional(),
  /** Without an address, no events are sent to n8n. */
  N8N_WEBHOOK_URL: z.url({ protocol: /^https?$/ }).optional(),
  N8N_WEBHOOK_SECRET: z.string().min(16).optional(),
  /** Without an address, errors appear in the log only. */
  SENTRY_DSN: z.url({ protocol: /^https?$/ }).optional(),
});

const isLocal = (url: string) => ["localhost", "127.0.0.1"].includes(new URL(url).hostname);

const complete = envSchema.superRefine((env, context) => {
  if (env.NODE_ENV === "production") {
    for (const name of ["APP_URL", "SUPABASE_URL", "N8N_WEBHOOK_URL"] as const) {
      const url = env[name];
      if (url && !isLocal(url) && !url.startsWith("https://")) {
        context.addIssue({ code: "custom", path: [name], message: "Must use https in production" });
      }
    }
    // The owner of the tables ignores their access rules.
    if (!new URL(env.DATABASE_URL).username.startsWith("mschools_api")) {
      context.addIssue({
        code: "custom",
        path: ["DATABASE_URL"],
        message: "Must sign in as mschools_api in production",
      });
    }
  }
  for (const [name, needed] of [
    ["RESEND_API_KEY", "EMAIL_FROM"],
    ["N8N_WEBHOOK_URL", "N8N_WEBHOOK_SECRET"],
  ] as const) {
    if (env[name] && !env[needed]) {
      context.addIssue({
        code: "custom",
        path: [needed],
        message: `Required together with ${name}`,
      });
    }
  }
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // Blank entries copied from .env.example count as unset.
  const provided = Object.fromEntries(Object.entries(source).filter(([, value]) => value !== ""));
  // Hosts such as Railway choose the port themselves.
  provided.API_PORT ??= provided.PORT;
  const result = complete.safeParse(provided);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

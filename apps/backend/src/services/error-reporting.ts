import * as Sentry from "@sentry/node";
import { DrizzleQueryError } from "drizzle-orm/errors";

const DATABASE_FIELDS = ["code", "constraint", "table", "column", "routine"] as const;

/**
 * A copy that is safe to log or send to another service. Failed queries carry their
 * values, and PostgreSQL repeats them in the details. Both can be personal data.
 */
export function withoutValues(error: unknown): Error {
  if (!(error instanceof Error)) return new Error("A value that is not an error was thrown");
  const isQuery = error instanceof DrizzleQueryError;
  const message = isQuery ? `Failed query: ${error.query}` : error.message;
  const safe = new Error(message, {
    ...(error.cause instanceof Error && { cause: withoutValues(error.cause) }),
  });
  safe.name = isQuery ? "DrizzleQueryError" : error.name;
  const frames = error.stack?.split("\n").filter((line) => /^\s+at /.test(line)) ?? [];
  safe.stack = [`${safe.name}: ${message}`, ...frames].join("\n");
  for (const field of DATABASE_FIELDS) {
    const value = (error as unknown as Record<string, unknown>)[field];
    if (typeof value === "string") Object.assign(safe, { [field]: value });
  }
  return safe;
}

export interface SerializedError {
  [field: string]: unknown;
  type: string;
  message: string;
  stack: string;
}

/** For the log: one flat object, with the causes inside. */
export function serializeError(error: unknown): SerializedError {
  const { name, message, stack = "", cause, ...fields } = withoutValues(error);
  return {
    type: name,
    message,
    stack,
    ...fields,
    ...(cause ? { cause: serializeError(cause) } : {}),
  };
}

export interface ErrorContext {
  requestId?: string;
  method?: string;
  /** The pattern of the route, such as /users/:id, and never the address itself. */
  route?: string;
}

export interface ErrorReporter {
  report(error: unknown, context?: ErrorContext): void;
  /** Waits until pending reports are sent. */
  close(): Promise<void>;
}

/** Sends unexpected errors to Sentry, without request contents, users or addresses. */
export function createErrorReporter(dsn: string, environment: string): ErrorReporter {
  Sentry.init({
    dsn,
    environment,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      hostName: false,
    },
    // The defaults also record outgoing requests and console output.
    defaultIntegrations: false,
    integrations: [Sentry.linkedErrorsIntegration()],
    maxBreadcrumbs: 0,
  });
  return {
    report(error, context = {}) {
      const safe = withoutValues(error);
      Sentry.captureException(safe, { tags: { ...context }, extra: { ...serializeError(safe) } });
    },
    close: async () => void (await Sentry.close(2000)),
  };
}

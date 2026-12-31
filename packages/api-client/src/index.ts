import type { ApiErrorBody, ApiSuccess, CurrentAccount, HealthStatus } from "@mschools/types";

export interface ApiClientOptions {
  /** Backend origin without the /api/v1 prefix. */
  baseUrl: string;
  /** Supplies the current access token. Each platform stores tokens its own way. */
  getAccessToken?: () => string | null | Promise<string | null>;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
}

export class ApiError extends Error {
  override readonly name = "ApiError";

  constructor(
    /** HTTP status, or 0 when no response was received. */
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

function isErrorBody(value: unknown): value is ApiErrorBody {
  const error = (value as ApiErrorBody | null | undefined)?.error;
  return typeof error?.code === "string" && typeof error.message === "string";
}

/**
 * Typed client for the central backend. It uses only fetch and AbortController,
 * so web and React Native can share it.
 */
export function createApiClient(options: ApiClientOptions) {
  const base = `${options.baseUrl.replace(/\/+$/, "")}/api/v1`;
  const timeoutMs = options.timeoutMs ?? 15_000;

  async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
    const headers: Record<string, string> = { accept: "application/json" };
    const token = await options.getAccessToken?.();
    if (token) headers.authorization = `Bearer ${token}`;
    if (init.body !== undefined) headers["content-type"] = "application/json";

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    let text: string;
    try {
      response = await (options.fetch ?? globalThis.fetch)(`${base}${path}`, {
        method: init.method ?? "GET",
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: controller.signal,
      });
      text = await response.text();
    } catch {
      throw controller.signal.aborted
        ? new ApiError(0, "TIMEOUT", "The request timed out")
        : new ApiError(0, "NETWORK_ERROR", "Could not reach the server");
    } finally {
      clearTimeout(timer);
    }

    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      throw new ApiError(response.status, "INVALID_RESPONSE", "The server returned invalid JSON");
    }

    if (!response.ok) {
      throw isErrorBody(body)
        ? new ApiError(response.status, body.error.code, body.error.message, body.error.details)
        : new ApiError(response.status, "HTTP_ERROR", `Request failed (${response.status})`);
    }
    return body as T;
  }

  return {
    request,
    health: async () => (await request<ApiSuccess<HealthStatus>>("/health")).data,
    me: async () => (await request<ApiSuccess<CurrentAccount>>("/auth/me")).data,
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

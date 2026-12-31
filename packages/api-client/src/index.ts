import type {
  AdminRole,
  ApiErrorBody,
  ApiPage,
  ApiSuccess,
  CurrentAccount,
  HealthStatus,
  Language,
  Profile,
  UserDetail,
  UserOverview,
  UserSummary,
} from "@mschools/types";
import type {
  RegisterAccountInput,
  SuspendUserInput,
  UpdateProfileInput,
  UserListQuery,
} from "@mschools/validation";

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

function toQuery(values: Record<string, string | number | undefined>): string {
  const pairs = Object.entries(values)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  return pairs.length > 0 ? `?${pairs.join("&")}` : "";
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

  const data = async <T>(path: string, init?: RequestOptions) =>
    (await request<ApiSuccess<T>>(path, init)).data;

  return {
    request,
    health: () => data<HealthStatus>("/health"),
    languages: () => data<Language[]>("/languages"),

    register: (body: RegisterAccountInput) =>
      data<CurrentAccount>("/auth/register", { method: "POST", body }),
    me: () => data<CurrentAccount>("/auth/me"),
    overview: () => data<UserOverview>("/users/me/overview"),
    deleteAccount: () => request<void>("/users/me", { method: "DELETE" }),

    profile: () => data<Profile>("/profiles/me"),
    updateProfile: (body: UpdateProfileInput) =>
      data<Profile>("/profiles/me", { method: "PATCH", body }),

    admin: {
      users: (query: Partial<UserListQuery> = {}) =>
        request<ApiPage<UserSummary>>(`/admin/users${toQuery(query)}`),
      user: (id: string) => data<UserDetail>(`/admin/users/${encodeURIComponent(id)}`),
      suspend: (id: string, body: SuspendUserInput) =>
        data<UserDetail>(`/admin/users/${encodeURIComponent(id)}/suspend`, {
          method: "POST",
          body,
        }),
      reactivate: (id: string) =>
        data<UserDetail>(`/admin/users/${encodeURIComponent(id)}/reactivate`, { method: "POST" }),
      grantRole: (id: string, role: AdminRole) =>
        data<UserDetail>(`/superadmin/users/${encodeURIComponent(id)}/roles/${role}`, {
          method: "PUT",
        }),
      revokeRole: (id: string, role: AdminRole) =>
        data<UserDetail>(`/superadmin/users/${encodeURIComponent(id)}/roles/${role}`, {
          method: "DELETE",
        }),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

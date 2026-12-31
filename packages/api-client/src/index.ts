import type {
  AdminOverview,
  Booking,
  BookingSummary,
  TutorAvailability,
  PriceQuote,
  PublicTutor,
  ServiceCategory,
  TutorCard,
  TutorProfile,
  TutorService,
  ApplicationReview,
  ApplicationSummary,
  AuditEntry,
  FileLink,
  PlatformSetting,
  Specialization,
  TutorApplication,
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
  ApplicationListQuery,
  AdminBookingListQuery,
  AvailabilityExceptionInput,
  AvailabilityInput,
  BookingListQuery,
  CancelBookingInput,
  CreateBookingInput,
  NoShowInput,
  SlotQuery,
  ServiceInput,
  TutorListQuery,
  TutorProfileInput,
  TutorStatusInput,
  AuditListQuery,
  DocumentUploadQuery,
  SaveApplicationInput,
  RegisterAccountInput,
  SuspendUserInput,
  UpdateProfileInput,
  UserListQuery,
} from "@mschools/validation";

const UPLOAD_TIMEOUT_MS = 90_000;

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
  /** Sends the file itself as the request body, with its own type. */
  file?: Blob;
  timeoutMs?: number;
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
    if (init.file) headers["content-type"] = init.file.type;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? timeoutMs);

    let response: Response;
    let text: string;
    try {
      response = await (options.fetch ?? globalThis.fetch)(`${base}${path}`, {
        method: init.method ?? "GET",
        headers,
        body: init.file ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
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

  const review = (id: string, action: string, text?: string) =>
    data<ApplicationReview>(`/admin/applications/${encodeURIComponent(id)}/${action}`, {
      method: "POST",
      ...(text !== undefined && { body: { text } }),
    });
  const application = (id: string) => `/applications/${encodeURIComponent(id)}`;

  const tutorProfile = (id: string) => `/tutor-profiles/${encodeURIComponent(id)}`;

  const booking = (id: string) => `/bookings/${encodeURIComponent(id)}`;

  return {
    request,
    health: () => data<HealthStatus>("/health"),
    languages: () => data<Language[]>("/languages"),

    specializations: () => data<Specialization[]>("/specializations"),
    serviceCategories: () => data<ServiceCategory[]>("/service-categories"),
    quote: (basePriceMinor: number) =>
      data<PriceQuote>(`/pricing/quote${toQuery({ basePriceMinor })}`),

    availability: (tutorId: string) =>
      data<TutorAvailability>(`${tutorProfile(tutorId)}/availability`),
    saveAvailability: (tutorId: string, body: AvailabilityInput) =>
      data<TutorAvailability>(`${tutorProfile(tutorId)}/availability`, { method: "PUT", body }),
    addException: (tutorId: string, body: AvailabilityExceptionInput) =>
      data<TutorAvailability>(`${tutorProfile(tutorId)}/availability-exceptions`, {
        method: "POST",
        body,
      }),
    removeException: (tutorId: string, exceptionId: string) =>
      data<TutorAvailability>(
        `${tutorProfile(tutorId)}/availability-exceptions/${encodeURIComponent(exceptionId)}`,
        { method: "DELETE" },
      ),

    /** Start times that can be booked. */
    slots: (query: SlotQuery) => data<string[]>(`/slots${toQuery(query)}`),
    book: (body: CreateBookingInput) => data<Booking>("/bookings", { method: "POST", body }),
    bookings: (query: Partial<BookingListQuery> = {}) =>
      request<ApiPage<BookingSummary>>(`/bookings${toQuery(query)}`),
    booking: (id: string) => data<Booking>(booking(id)),
    cancelBooking: (id: string, body: CancelBookingInput) =>
      data<Booking>(`${booking(id)}/cancel`, { method: "POST", body }),
    completeBooking: (id: string) => data<Booking>(`${booking(id)}/complete`, { method: "POST" }),
    reportNoShow: (id: string, party: NoShowInput["party"]) =>
      data<Booking>(`${booking(id)}/no-show`, { method: "POST", body: { party } }),

    /** Public tutor pages. */
    tutors: (query: Partial<TutorListQuery> = {}) =>
      request<ApiPage<TutorCard>>(`/tutors${toQuery(query)}`),
    tutor: (slug: string) => data<PublicTutor>(`/tutors/${encodeURIComponent(slug)}`),

    /** Managed by the tutor, or by an administrator. The id is the tutor's account ID. */
    tutorProfile: (id: string) => data<TutorProfile>(tutorProfile(id)),
    saveTutorProfile: (id: string, body: TutorProfileInput) =>
      data<TutorProfile>(tutorProfile(id), { method: "PUT", body }),
    setTutorStatus: (id: string, status: TutorStatusInput["status"]) =>
      data<TutorProfile>(`${tutorProfile(id)}/status`, { method: "PUT", body: { status } }),
    services: (tutorId: string) => data<TutorService[]>(`${tutorProfile(tutorId)}/services`),
    createService: (tutorId: string, body: ServiceInput) =>
      data<TutorService[]>(`${tutorProfile(tutorId)}/services`, { method: "POST", body }),
    updateService: (id: string, body: ServiceInput) =>
      data<TutorService[]>(`/services/${encodeURIComponent(id)}`, { method: "PUT", body }),
    archiveService: (id: string) =>
      data<TutorService[]>(`/services/${encodeURIComponent(id)}`, { method: "DELETE" }),

    register: (body: RegisterAccountInput) =>
      data<CurrentAccount>("/auth/register", { method: "POST", body }),
    me: () => data<CurrentAccount>("/auth/me"),
    overview: () => data<UserOverview>("/users/me/overview"),
    deleteAccount: () => request<void>("/users/me", { method: "DELETE" }),

    profile: () => data<Profile>("/profiles/me"),
    updateProfile: (body: UpdateProfileInput) =>
      data<Profile>("/profiles/me", { method: "PATCH", body }),

    setAvatar: (file: Blob) =>
      data<Profile>("/profiles/me/avatar", { method: "PUT", file, timeoutMs: UPLOAD_TIMEOUT_MS }),
    removeAvatar: () => data<Profile>("/profiles/me/avatar", { method: "DELETE" }),

    applications: {
      mine: () => data<TutorApplication | null>("/applications/me"),
      create: () => data<TutorApplication>("/applications", { method: "POST" }),
      save: (id: string, body: SaveApplicationInput) =>
        data<TutorApplication>(application(id), { method: "PATCH", body }),
      submit: (id: string) =>
        data<TutorApplication>(`${application(id)}/submit`, { method: "POST" }),
      withdraw: (id: string) =>
        data<TutorApplication>(`${application(id)}/withdraw`, { method: "POST" }),
      answer: (id: string, text: string) =>
        data<TutorApplication>(`${application(id)}/info-response`, {
          method: "POST",
          body: { text },
        }),
      upload: (id: string, query: DocumentUploadQuery, file: Blob) =>
        data<TutorApplication>(`${application(id)}/documents${toQuery(query)}`, {
          method: "POST",
          file,
          timeoutMs: UPLOAD_TIMEOUT_MS,
        }),
      removeDocument: (id: string, documentId: string) =>
        data<TutorApplication>(`${application(id)}/documents/${encodeURIComponent(documentId)}`, {
          method: "DELETE",
        }),
      documentLink: (documentId: string) =>
        data<FileLink>(`/applications/documents/${encodeURIComponent(documentId)}/link`, {
          method: "POST",
        }),
    },

    admin: {
      overview: () => data<AdminOverview>("/admin/overview"),
      bookings: (query: Partial<AdminBookingListQuery> = {}) =>
        request<ApiPage<BookingSummary>>(`/admin/bookings${toQuery(query)}`),
      applications: (query: Partial<ApplicationListQuery> = {}) =>
        request<ApiPage<ApplicationSummary>>(`/admin/applications${toQuery(query)}`),
      application: (id: string) =>
        data<ApplicationReview>(`/admin/applications/${encodeURIComponent(id)}`),
      startReview: (id: string) => review(id, "start-review"),
      addNote: (id: string, text: string) => review(id, "notes", text),
      requestInfo: (id: string, text: string) => review(id, "request-info", text),
      approve: (id: string) => review(id, "approve"),
      reject: (id: string, reason: string) => review(id, "reject", reason),
      auditLogs: (query: Partial<AuditListQuery> = {}) =>
        request<ApiPage<AuditEntry>>(`/admin/audit-logs${toQuery(query)}`),
      settings: () => data<PlatformSetting[]>("/admin/settings"),
      updateSetting: (key: string, value: number) =>
        data<PlatformSetting>(`/admin/settings/${encodeURIComponent(key)}`, {
          method: "PUT",
          body: { value },
        }),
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

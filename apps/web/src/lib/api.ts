import { ApiError, createApiClient } from "@mschools/api-client";
import { getSupabase } from "./supabase";

export const api = createApiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000",
  getAccessToken: async () =>
    (await getSupabase().auth.getSession()).data.session?.access_token ?? null,
});

/** A message that can be shown to the user. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError && Array.isArray(error.details)) {
    const [first] = error.details as { message?: string }[];
    if (first?.message) return first.message;
  }
  return error instanceof Error ? error.message : "Something went wrong";
}

import { ApiError, createApiClient } from "@mschools/api-client";
import { cache } from "react";

/** For server-rendered public pages. It has no session, so it sees only public data. */
const api = createApiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000",
});

/** Loaded once per request, for the page and its title. */
export const getPublicTutor = cache(async (slug: string) => {
  try {
    return await api.tutor(slug);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
});

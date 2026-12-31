import { ApiError, createApiClient } from "@mschools/api-client";
import { cache } from "react";

/** For server-rendered public pages. It has no session, so it sees only public data. */
const api = createApiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000",
});

const orNull = async <T>(request: Promise<T>): Promise<T | null> => {
  try {
    return await request;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
};

/** Loaded once per request, for the page and its title. */
export const getPublicTutor = cache((slug: string) => orNull(api.tutor(slug)));
export const getPublicCourse = cache((slug: string) => orNull(api.course(slug)));

import { createApiClient } from "@mschools/api-client";

export const api = createApiClient({
  baseUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000",
});

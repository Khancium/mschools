import { expect, it, vi } from "vitest";
import { createApiClient } from "./index.js";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

it("calls the versioned API with the access token", async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(json({ data: { status: "ok" } }));
  const api = createApiClient({ baseUrl: "http://api.test/", getAccessToken: () => "abc", fetch });

  await expect(api.health()).resolves.toEqual({ status: "ok" });
  expect(fetch).toHaveBeenCalledWith(
    "http://api.test/api/v1/health",
    expect.objectContaining({ headers: expect.objectContaining({ authorization: "Bearer abc" }) }),
  );
});

it("turns a structured error into an ApiError", async () => {
  const fetch = async () => json({ error: { code: "FORBIDDEN", message: "No" } }, 403);
  const api = createApiClient({ baseUrl: "http://api.test", fetch });

  await expect(api.request("/x")).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });
});

it("reports invalid JSON", async () => {
  const fetch = async () => new Response("<html>", { status: 502 });
  const api = createApiClient({ baseUrl: "http://api.test", fetch });

  await expect(api.request("/x")).rejects.toMatchObject({ status: 502, code: "INVALID_RESPONSE" });
});

it("aborts slow requests", async () => {
  const fetch: typeof globalThis.fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
    });
  const api = createApiClient({ baseUrl: "http://api.test", timeoutMs: 10, fetch });

  await expect(api.request("/x")).rejects.toMatchObject({ status: 0, code: "TIMEOUT" });
});

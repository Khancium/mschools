import { afterAll, beforeAll, expect, it } from "vitest";
import { buildApp } from "./app.js";

const app = buildApp();

beforeAll(async () => {
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

it("serves health under the versioned prefix only", async () => {
  const response = await app.inject("/api/v1/health");
  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ data: { status: "ok" } });
  expect((await app.inject("/health")).statusCode).toBe(404);
});

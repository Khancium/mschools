import { expect, it } from "vitest";
import { loadEnv } from "./env.js";

it("treats blank values as unset", () => {
  expect(loadEnv({ API_PORT: "", NODE_ENV: "" })).toMatchObject({
    API_PORT: 4000,
    NODE_ENV: "development",
  });
});

it("names the invalid variable", () => {
  expect(() => loadEnv({ API_PORT: "abc" })).toThrow(/API_PORT/);
});

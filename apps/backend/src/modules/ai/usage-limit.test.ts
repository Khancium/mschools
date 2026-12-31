import { expect, it } from "vitest";
import { createUsageLimit } from "./usage-limit.js";

it("counts each user for one hour", () => {
  let now = 0;
  const use = createUsageLimit(2, () => now);
  use("a");
  now = 1_800_000;
  use("a");
  expect(() => use("a")).toThrow(/Try again later/);
  use("b");
  now = 3_600_000;
  use("a");
  expect(() => use("a")).toThrow();
});

import { describe, expect, it } from "vitest";
import { minorUnitsSchema, paginationQuerySchema, timeZoneSchema } from "./index.js";

describe("paginationQuerySchema", () => {
  it("applies defaults and coerces query strings", () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(paginationQuerySchema.parse({ page: "3" }).page).toBe(3);
  });

  it("caps the page size", () => {
    expect(paginationQuerySchema.safeParse({ pageSize: 101 }).success).toBe(false);
  });
});

describe("timeZoneSchema", () => {
  it.each(["Asia/Karachi", "Europe/London", "America/New_York", "Asia/Dubai"])(
    "accepts %s",
    (zone) => expect(timeZoneSchema.safeParse(zone).success).toBe(true),
  );

  it.each(["", "Mars/Olympus", "+05:00"])("rejects %j", (zone) =>
    expect(timeZoneSchema.safeParse(zone).success).toBe(false),
  );
});

describe("minorUnitsSchema", () => {
  it.each([-1, 19.99])("rejects %d", (amount) =>
    expect(minorUnitsSchema.safeParse(amount).success).toBe(false),
  );
});

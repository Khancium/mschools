import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applicationSubmissionSchema } from "./index.js";

const { dateOfBirth } = applicationSubmissionSchema.shape;

describe("the minimum age of tutors", () => {
  beforeEach(() => void vi.useFakeTimers({ now: new Date("2027-03-01T12:00:00Z") }));
  afterEach(() => void vi.useRealTimers());

  it.each(["2009-03-01", "2009-02-28", "1990-05-01"])("accepts %s", (date) =>
    expect(dateOfBirth.safeParse(date).success).toBe(true),
  );

  it.each(["2009-03-02", "2015-01-01", "2030-01-01"])("rejects %s", (date) =>
    expect(dateOfBirth.safeParse(date).error?.issues[0]?.message).toBe(
      "Tutors must be at least 18 years old",
    ),
  );

  it.each([null, "", "1899-12-31"])("rejects %j", (date) =>
    expect(dateOfBirth.safeParse(date).success).toBe(false),
  );
});

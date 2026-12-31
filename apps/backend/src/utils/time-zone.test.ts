import { describe, expect, it } from "vitest";
import { isoWeekday, localDate, localToInstant, zoneOffset } from "./time-zone.js";

const at = (date: string, minute: number, zone: string) =>
  new Date(localToInstant(date, minute, zone)).toISOString();

describe("localToInstant", () => {
  it.each([
    ["Asia/Karachi", "2027-01-15", 540, "2027-01-15T04:00:00.000Z"],
    ["Asia/Kathmandu", "2027-01-15", 540, "2027-01-15T03:15:00.000Z"],
    ["Europe/London", "2027-01-15", 540, "2027-01-15T09:00:00.000Z"],
    ["Europe/London", "2027-07-15", 540, "2027-07-15T08:00:00.000Z"],
    ["Pacific/Auckland", "2027-01-15", 540, "2027-01-14T20:00:00.000Z"],
    ["America/New_York", "2027-01-15", 1440, "2027-01-16T05:00:00.000Z"],
  ])("%s on %s", (zone, date, minute, expected) => expect(at(date, minute, zone)).toBe(expected));

  it("moves on times that are skipped when clocks go forward", () => {
    // In New York, 02:00 becomes 03:00 on 14 March 2027.
    expect(at("2027-03-14", 90, "America/New_York")).toBe("2027-03-14T06:30:00.000Z");
    expect(at("2027-03-14", 150, "America/New_York")).toBe("2027-03-14T07:30:00.000Z");
    expect(at("2027-03-14", 180, "America/New_York")).toBe("2027-03-14T07:00:00.000Z");
  });

  it("uses the first of two equal times when clocks go back", () => {
    // In New York, 02:00 becomes 01:00 on 7 November 2027.
    expect(at("2027-11-07", 90, "America/New_York")).toBe("2027-11-07T05:30:00.000Z");
    expect(at("2027-11-07", 120, "America/New_York")).toBe("2027-11-07T07:00:00.000Z");
  });
});

it("reads the calendar of a zone", () => {
  const instant = Date.parse("2027-01-31T20:30:00Z");
  expect(localDate(instant, "Asia/Karachi")).toBe("2027-02-01");
  expect(localDate(instant, "America/New_York")).toBe("2027-01-31");
  expect(zoneOffset(instant, "Asia/Karachi")).toBe(5 * 3_600_000);
  expect(isoWeekday("2027-02-01")).toBe(1);
  expect(isoWeekday("2027-01-31")).toBe(7);
});

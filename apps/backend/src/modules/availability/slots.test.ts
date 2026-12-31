import { describe, expect, it } from "vitest";
import { generateSlots, type SlotRequest } from "./slots.js";

const ms = (text: string) => Date.parse(text);
const period = (start: string, end: string) => ({ start: ms(start), end: ms(end) });
const window = (weekday: number, startHour: number, endHour: number) => ({
  weekday,
  startMinute: startHour * 60,
  endMinute: endHour * 60,
  validFrom: "2027-01-01",
  validUntil: null as string | null,
});

/** Monday 1 February 2027, 09:00 to 12:00 in Karachi, which is 04:00 to 07:00 UTC. */
const slots = (changes: Partial<SlotRequest> = {}) =>
  generateSlots({
    timeZone: "Asia/Karachi",
    weekly: [window(1, 9, 12)],
    exceptions: [],
    busy: [],
    durationMinutes: 60,
    bufferMinutes: 0,
    range: period("2027-02-01T00:00:00Z", "2027-02-02T00:00:00Z"),
    ...changes,
  }).map((slot) => new Date(slot).toISOString().slice(5, 16));

describe("generateSlots", () => {
  it("offers every half hour in which the lesson still fits", () => {
    expect(slots()).toEqual([
      "02-01T04:00",
      "02-01T04:30",
      "02-01T05:00",
      "02-01T05:30",
      "02-01T06:00",
    ]);
    expect(slots({ durationMinutes: 180 })).toEqual(["02-01T04:00"]);
    expect(slots({ durationMinutes: 240 })).toEqual([]);
  });

  it("stays within the requested period", () => {
    const range = period("2027-02-01T04:10:00Z", "2027-02-01T05:30:00Z");
    expect(slots({ range })).toEqual(["02-01T04:30", "02-01T05:00"]);
  });

  it("leaves out taken time, with the buffer after the new lesson", () => {
    const busy = [period("2027-02-01T05:30:00Z", "2027-02-01T06:00:00Z")];
    expect(slots({ busy })).toEqual(["02-01T04:00", "02-01T04:30", "02-01T06:00"]);
    expect(slots({ busy, bufferMinutes: 10 })).toEqual(["02-01T04:00", "02-01T06:00"]);
  });

  it("lets time off win over weekly times and extra openings", () => {
    const opening = {
      type: "AVAILABLE" as const,
      ...period("2027-02-01T10:00:00Z", "2027-02-01T12:00:00Z"),
    };
    expect(slots({ exceptions: [opening] })).toContain("02-01T11:00");
    const off = {
      type: "UNAVAILABLE" as const,
      ...period("2027-02-01T05:00:00Z", "2027-02-01T11:00:00Z"),
    };
    expect(slots({ exceptions: [off, opening] })).toEqual(["02-01T04:00", "02-01T11:00"]);
  });

  it("joins windows that meet at midnight", () => {
    const weekly = [window(1, 23, 24), window(2, 0, 1)];
    expect(slots({ weekly, durationMinutes: 120 })).toEqual(["02-01T18:00"]);
  });

  it("finds the weekday in the tutor's zone, not in UTC", () => {
    // Monday 08:00 in Auckland is still Sunday in UTC.
    const range = period("2027-01-31T00:00:00Z", "2027-02-01T00:00:00Z");
    expect(slots({ timeZone: "Pacific/Auckland", weekly: [window(1, 8, 9)], range })).toEqual([
      "01-31T19:00",
    ]);
  });

  it("respects the dates of a window", () => {
    expect(slots({ weekly: [{ ...window(1, 9, 12), validFrom: "2027-02-02" }] })).toEqual([]);
    expect(slots({ weekly: [{ ...window(1, 9, 12), validUntil: "2027-01-31" }] })).toEqual([]);
  });

  it("keeps the tutor's clock time when summer time begins", () => {
    // London changes on Sunday 28 March 2027.
    const weekly = [6, 7].map((weekday) => window(weekday, 9, 10));
    const range = period("2027-03-27T00:00:00Z", "2027-03-29T00:00:00Z");
    expect(slots({ timeZone: "Europe/London", weekly, range })).toEqual([
      "03-27T09:00",
      "03-28T08:00",
    ]);
  });

  it("does not offer the hour that is skipped", () => {
    // New York has no 02:00 to 03:00 on 14 March 2027.
    const range = period("2027-03-14T00:00:00Z", "2027-03-15T00:00:00Z");
    expect(slots({ timeZone: "America/New_York", weekly: [window(7, 1, 4)], range })).toEqual([
      "03-14T06:00",
      "03-14T06:30",
      "03-14T07:00",
    ]);
  });

  it("aligns to the clock in zones with quarter-hour offsets", () => {
    expect(slots({ timeZone: "Asia/Kathmandu", weekly: [window(1, 9, 10)] })).toEqual([
      "02-01T03:15",
    ]);
  });
});

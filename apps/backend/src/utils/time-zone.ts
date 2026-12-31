const MINUTE = 60_000;
const DAY = 86_400_000;

const formats = new Map<string, Intl.DateTimeFormat>();
function formatFor(timeZone: string) {
  let format = formats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formats.set(timeZone, format);
  }
  return format;
}

/** The clock reading in a zone, expressed as if it were UTC. */
function wallClock(instant: number, timeZone: string): number {
  const parts: Record<string, number> = {};
  for (const { type, value } of formatFor(timeZone).formatToParts(instant)) {
    parts[type] = Number(value);
  }
  const { year, month, day, hour, minute, second } = parts;
  return Date.UTC(year!, month! - 1, day, hour, minute, second);
}

/** Milliseconds that a zone is ahead of UTC at an instant. */
export function zoneOffset(instant: number, timeZone: string): number {
  const whole = Math.floor(instant / 1000) * 1000;
  return wallClock(whole, timeZone) - whole;
}

/** The calendar date in a zone, such as "2027-03-28". */
export const localDate = (instant: number, timeZone: string) =>
  new Date(wallClock(instant, timeZone)).toISOString().slice(0, 10);

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

/** ISO: 1 is Monday and 7 is Sunday. */
export const isoWeekday = (date: string) => new Date(date).getUTCDay() || 7;

/**
 * The instant at which a zone's clock shows a time, given in minutes after
 * midnight. When clocks go back, the first of the two moments counts. A time
 * that is skipped when clocks go forward moves on by the skipped hour.
 */
export function localToInstant(date: string, minute: number, timeZone: string): number {
  const wall = Date.parse(date) + minute * MINUTE;
  const before = zoneOffset(wall - DAY, timeZone);
  const after = zoneOffset(wall + DAY, timeZone);
  for (const offset of [before, after]) {
    if (zoneOffset(wall - offset, timeZone) === offset) return wall - offset;
  }
  return wall - before;
}

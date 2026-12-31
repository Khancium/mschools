import { type AvailabilityExceptionType, SLOT_STEP_MINUTES } from "@mschools/constants";
import {
  addDays,
  isoWeekday,
  localDate,
  localToInstant,
  zoneOffset,
} from "../../utils/time-zone.js";

const MINUTE = 60_000;
const STEP = SLOT_STEP_MINUTES * MINUTE;

/** Milliseconds since 1970. The end is not included. */
export interface Period {
  start: number;
  end: number;
}

export interface WeeklyWindow {
  weekday: number;
  startMinute: number;
  endMinute: number;
  validFrom: string;
  validUntil: string | null;
}

export interface SlotRequest {
  timeZone: string;
  weekly: WeeklyWindow[];
  exceptions: (Period & { type: AvailabilityExceptionType })[];
  /** Time already taken, including the buffers of earlier bookings. */
  busy: Period[];
  durationMinutes: number;
  bufferMinutes: number;
  /** Slots start within this period. */
  range: Period;
}

function merge(periods: Period[]): Period[] {
  const merged: Period[] = [];
  for (const period of periods.toSorted((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && period.start <= last.end) last.end = Math.max(last.end, period.end);
    else merged.push({ ...period });
  }
  return merged;
}

const subtract = (periods: Period[], removed: Period) =>
  periods
    .flatMap(({ start, end }) => [
      { start, end: Math.min(end, removed.start) },
      { start: Math.max(start, removed.end), end },
    ])
    .filter(({ start, end }) => end > start);

function weeklyPeriods({ weekly, timeZone, range }: SlotRequest): Period[] {
  const periods: Period[] = [];
  // A day earlier, because a window can begin before the range and reach into it.
  const last = localDate(range.end, timeZone);
  for (let date = addDays(localDate(range.start, timeZone), -1); date <= last;) {
    const weekday = isoWeekday(date);
    for (const window of weekly) {
      const isValid =
        window.weekday === weekday &&
        window.validFrom <= date &&
        (window.validUntil === null || date <= window.validUntil);
      if (!isValid) continue;
      periods.push({
        start: localToInstant(date, window.startMinute, timeZone),
        end: localToInstant(date, window.endMinute, timeZone),
      });
    }
    date = addDays(date, 1);
  }
  return periods;
}

/** The start of every lesson that can be booked. */
export function generateSlots(request: SlotRequest): number[] {
  const { timeZone, exceptions, busy, range } = request;
  const duration = request.durationMinutes * MINUTE;
  const buffer = request.bufferMinutes * MINUTE;

  const openings = exceptions.filter(({ type }) => type === "AVAILABLE");
  let open = merge([...weeklyPeriods(request), ...openings]);
  for (const exception of exceptions) {
    if (exception.type === "UNAVAILABLE") open = subtract(open, exception);
  }

  const slots: number[] = [];
  for (const { start, end } of open) {
    const offset = zoneOffset(start, timeZone);
    const first = Math.ceil((start + offset) / STEP) * STEP - offset;
    for (let slot = first; slot + duration <= end && slot < range.end; slot += STEP) {
      const reservedUntil = slot + duration + buffer;
      const isFree = !busy.some((taken) => taken.start < reservedUntil && slot < taken.end);
      if (slot >= range.start && isFree) slots.push(slot);
    }
  }
  return slots;
}

import {
  AVAILABILITY_EXCEPTION_TYPES,
  BOOKING_CANCELLATION_REASONS,
  BOOKING_PARTIES,
  BOOKING_STATUSES,
  SLOT_STEP_MINUTES,
} from "@mschools/constants";
import { z } from "zod";
import { paginationQuerySchema, timeZoneSchema } from "./common.js";

const minuteOfDay = z
  .number()
  .int()
  .min(0)
  .max(1440)
  .multipleOf(SLOT_STEP_MINUTES, "Choose a full or half hour");

const windowSchema = z
  .strictObject({
    /** ISO: 1 is Monday and 7 is Sunday. */
    weekday: z.number().int().min(1).max(7),
    startMinute: minuteOfDay,
    endMinute: minuteOfDay,
  })
  .refine((window) => window.endMinute > window.startMinute, {
    error: "The end must be after the start",
    path: ["endMinute"],
  });
export type AvailabilityWindow = z.infer<typeof windowSchema>;

const overlaps = (windows: AvailabilityWindow[]) =>
  windows.some((a, index) =>
    windows
      .slice(index + 1)
      .some(
        (b) =>
          a.weekday === b.weekday && a.startMinute < b.endMinute && b.startMinute < a.endMinute,
      ),
  );

/** Weekly times are on the clock of the tutor's time zone. */
export const availabilitySchema = z.strictObject({
  timeZone: timeZoneSchema,
  bufferMinutes: z.number().int().min(0).max(240),
  minNoticeMinutes: z.number().int().min(0).max(43_200),
  maxAdvanceDays: z.number().int().min(1).max(365),
  weekly: z
    .array(windowSchema)
    .max(100)
    .refine((windows) => !overlaps(windows), { error: "Times on the same day overlap" }),
});
export type AvailabilityInput = z.infer<typeof availabilitySchema>;

const localTime = z.strictObject({ date: z.iso.date("Enter a date"), minute: minuteOfDay });
const sortable = ({ date, minute }: z.infer<typeof localTime>) =>
  `${date} ${String(minute).padStart(4, "0")}`;

/** Start and end are on the clock of the tutor's time zone. */
export const availabilityExceptionSchema = z
  .strictObject({
    type: z.enum(AVAILABILITY_EXCEPTION_TYPES),
    start: localTime,
    end: localTime,
    reason: z.string().trim().min(1).max(200).nullable(),
  })
  .refine(({ start, end }) => sortable(end) > sortable(start), {
    error: "The end must be after the start",
    path: ["end"],
  });
export type AvailabilityExceptionInput = z.infer<typeof availabilityExceptionSchema>;

const instantSchema = z.iso.datetime({ offset: true });
const MAX_SLOT_DAYS = 35;

export const slotQuerySchema = z
  .strictObject({ durationId: z.uuid(), from: instantSchema, to: instantSchema })
  .refine(
    ({ from, to }) => {
      const span = Date.parse(to) - Date.parse(from);
      return span > 0 && span <= MAX_SLOT_DAYS * 86_400_000;
    },
    { error: `Ask for at most ${MAX_SLOT_DAYS} days`, path: ["to"] },
  );
export type SlotQuery = z.infer<typeof slotQuerySchema>;

export const createBookingSchema = z.strictObject({
  serviceDurationId: z.uuid(),
  startsAt: instantSchema,
  note: z.string().trim().min(1).max(1000).nullable(),
  /** The price the student saw. It is only compared, so nobody books at an unseen price. */
  expectedPriceMinor: z.number().int().min(0),
});
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const cancelBookingSchema = z.strictObject({
  reason: z.enum(BOOKING_CANCELLATION_REASONS),
  note: z.string().trim().min(1).max(500).nullable(),
});
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;

export const noShowSchema = z.strictObject({ party: z.enum(BOOKING_PARTIES) });
export type NoShowInput = z.infer<typeof noShowSchema>;

export const bookingListQuerySchema = paginationQuerySchema.extend({
  role: z.enum(["student", "tutor"]).default("student"),
  period: z.enum(["upcoming", "past"]).default("upcoming"),
});
export type BookingListQuery = z.infer<typeof bookingListQuerySchema>;

export const adminBookingListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().min(1).max(200).optional(),
  status: z.enum(BOOKING_STATUSES).optional(),
});
export type AdminBookingListQuery = z.infer<typeof adminBookingListQuerySchema>;

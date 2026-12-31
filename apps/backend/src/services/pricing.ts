import { type Database, platformSettings, type Transaction } from "@mschools/database";
import { PLATFORM_SETTINGS } from "@mschools/validation";
import { eq } from "drizzle-orm";

const BPS = 10_000;

/** Whole minor units, rounded half up. The bookings table checks the same formula. */
export function calculatePrice(basePriceMinor: number, markupBps: number) {
  const markupMinor = Math.floor((basePriceMinor * markupBps + BPS / 2) / BPS);
  return { basePriceMinor, markupMinor, studentPriceMinor: basePriceMinor + markupMinor };
}

export async function getMarkupBps(db: Database | Transaction): Promise<number> {
  const [row] = await db
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, "pricing.markup_bps"));
  return PLATFORM_SETTINGS["pricing.markup_bps"].parse(row?.value);
}

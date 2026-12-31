import { describe, expect, it } from "vitest";
import { calculatePrice } from "./pricing.js";

describe("calculatePrice", () => {
  it.each([
    [2000, 1500, 300, 2300],
    [1999, 1500, 300, 2299],
    [10, 1500, 2, 12],
    [3, 1500, 0, 3],
    [0, 1500, 0, 0],
    [2000, 0, 0, 2000],
    [2000, 1250, 250, 2250],
    [1_000_000, 10_000, 1_000_000, 2_000_000],
  ])("%d at %d basis points", (base, bps, markupMinor, studentPriceMinor) =>
    expect(calculatePrice(base, bps)).toEqual({
      basePriceMinor: base,
      markupMinor,
      studentPriceMinor,
    }),
  );
});

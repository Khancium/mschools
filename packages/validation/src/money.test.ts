import { describe, expect, it } from "vitest";
import { formatMoney, parsePrice, priceText } from "./index.js";

describe("parsePrice", () => {
  it.each([
    ["20", 2000],
    ["19.99", 1999],
    ["1.1", 110],
    ["0", 0],
    [" 4.35 ", 435],
  ])("reads %j", (text, minor) => expect(parsePrice(text)).toBe(minor));

  it.each(["", "-1", "1.999", "1,50", "1e3", "abc", "."])("refuses %j", (text) =>
    expect(parsePrice(text)).toBeNull(),
  );
});

it("writes prices", () => {
  expect(priceText(1905)).toBe("19.05");
  expect(formatMoney(2300, "USD")).toBe("$23.00");
});

/** Turns typed text such as "19.99" into minor units without floating point, or null. */
export function parsePrice(text: string): number | null {
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/** The reverse of parsePrice, for filling in a form. */
export const priceText = (minor: number) =>
  `${Math.trunc(minor / 100)}.${String(minor % 100).padStart(2, "0")}`;

export const formatMoney = (minor: number, currency: string, locale = "en") =>
  new Intl.NumberFormat(locale, { style: "currency", currency }).format(minor / 100);

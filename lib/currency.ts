/**
 * Currency for deal values in the CRM, picked from where the visitor is.
 * Vercel sets `x-vercel-ip-country` (ISO 3166-1 alpha-2) on every request;
 * Cloudflare sets `cf-ipcountry`. Falls back to EUR.
 */

const COUNTRY_CURRENCY: Record<string, string> = {
  ES: "EUR", PT: "EUR", FR: "EUR", IT: "EUR", DE: "EUR", NL: "EUR", BE: "EUR", IE: "EUR", AT: "EUR",
  FI: "EUR", GR: "EUR", LU: "EUR", SK: "EUR", SI: "EUR", EE: "EUR", LV: "EUR", LT: "EUR", HR: "EUR",
  MT: "EUR", CY: "EUR", AD: "EUR",
  MX: "MXN", CO: "COP", AR: "ARS", CL: "CLP", PE: "PEN", UY: "UYU", PY: "PYG", BO: "BOB",
  VE: "USD", EC: "USD", SV: "USD", PA: "USD", PR: "USD", US: "USD",
  GT: "GTQ", HN: "HNL", NI: "NIO", CR: "CRC", DO: "DOP", CU: "CUP",
  BR: "BRL", GB: "GBP", CA: "CAD", CH: "CHF",
};

export const SUPPORTED_CURRENCIES = Array.from(new Set([...Object.values(COUNTRY_CURRENCY), "EUR", "USD"])).sort();

export function currencyForCountry(country: string | null | undefined): string {
  if (!country) return "EUR";
  return COUNTRY_CURRENCY[country.toUpperCase()] ?? "EUR";
}

export function currencyFromHeaders(headers: Headers): string {
  return currencyForCountry(headers.get("x-vercel-ip-country") ?? headers.get("cf-ipcountry"));
}

export function isSupportedCurrency(value: unknown): value is string {
  return typeof value === "string" && SUPPORTED_CURRENCIES.includes(value);
}

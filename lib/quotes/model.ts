import { isSupportedCurrency } from "@/lib/currency";

export type QuoteStatus = "draft" | "sent" | "viewed" | "accepted" | "rejected" | "expired";
export type QuoteItem = { description: string; qty: number; unit_price: number };
export type BusinessProfile = {
  businessName: string; taxId: string; email: string; phone: string; address: string;
  logoUrl: string; brandColor: string; defaultTerms: string; defaultValidityDays: number;
  currency: string; taxRate: number;
};
export type QuoteCustomer = { name: string; address: string; phone: string; email: string; taxId: string };
export type QuoteContent = {
  title: string; items: QuoteItem[]; discount: number; taxRate: number; currency: string;
  notes: string; terms: string; validUntil: string; customer: QuoteCustomer;
};
export type Quote = QuoteContent & {
  id: string; leadId: string | null; number: string; publicToken: string; status: QuoteStatus; validTimezone: string;
  business: BusinessProfile; sentAt: string | null; viewedAt: string | null; acceptedAt: string | null;
  acceptedName: string | null; createdAt: string; updatedAt: string; revision: number;
  rejectionCount: number; rejectionResolvedAt: string | null;
};
export const DEFAULT_BUSINESS: BusinessProfile = {
  businessName: "", taxId: "", email: "", phone: "", address: "", logoUrl: "",
  brandColor: "#5b36e6", defaultTerms: "", defaultValidityDays: 15, currency: "EUR", taxRate: 21,
};
export const TOKEN_RE = /^[a-f0-9]{64}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cents = (value: number) => Math.round(value * 100 + 1e-7);
const roundMoney = (value: number) => cents(value) / 100;
const lineCents = (item: QuoteItem) => Math.round(cents(item.qty) * cents(item.unit_price) / 100);

export function quoteLineAmount(item: QuoteItem) {
  return lineCents(item) / 100;
}

/** Discount is a fixed amount, applied before tax. Round every line and tax to cents. */
export function quoteTotals(content: Pick<QuoteContent, "items" | "discount" | "taxRate">) {
  const subtotal = content.items.reduce((sum, item) => sum + lineCents(item), 0);
  const discount = cents(content.discount);
  const base = Math.max(0, subtotal - discount);
  const tax = Math.round(base * cents(content.taxRate) / 10_000);
  return { subtotal: subtotal / 100, discount: discount / 100, tax: tax / 100, total: (base + tax) / 100 };
}

export function quoteDate(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  return ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
}

export function effectiveStatus(quote: Pick<Quote, "status" | "validUntil" | "validTimezone">, now = new Date()): QuoteStatus {
  return ["sent", "viewed"].includes(quote.status) && quote.validUntil < quoteDate(now, quote.validTimezone) ? "expired" : quote.status;
}

function text(value: unknown, max: number, required = false): string {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new Error("invalid");
  return value.trim();
}
function num(value: unknown, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new Error("invalid");
  return value;
}
export function parseBusiness(value: unknown): BusinessProfile {
  if (!value || typeof value !== "object") throw new Error("invalid");
  const v = value as Record<string, unknown>;
  const email = text(v.email, 254);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("invalid");
  if (typeof v.brandColor !== "string" || !/^#[0-9a-f]{6}$/i.test(v.brandColor) || !isSupportedCurrency(v.currency)) throw new Error("invalid");
  return {
    businessName: text(v.businessName, 160, true), taxId: text(v.taxId, 80), email,
    phone: text(v.phone, 50), address: text(v.address, 500), logoUrl: text(v.logoUrl, 2048),
    brandColor: v.brandColor, defaultTerms: text(v.defaultTerms, 10000),
    defaultValidityDays: Math.trunc(num(v.defaultValidityDays, 1, 365)), currency: v.currency, taxRate: roundMoney(num(v.taxRate, 0, 100)),
  };
}
export function parseContent(value: unknown): QuoteContent {
  if (!value || typeof value !== "object") throw new Error("invalid");
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v.items) || v.items.length > 100 || !isSupportedCurrency(v.currency)) throw new Error("invalid");
  const items = v.items.map((item) => ({ description: text(item?.description, 2000, true), qty: roundMoney(num(item?.qty, 0.01, 100000)), unit_price: roundMoney(num(item?.unit_price, 0, 1000000)) }));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v.validUntil)) || !Number.isFinite(Date.parse(`${v.validUntil}T00:00:00Z`)) || new Date(`${v.validUntil}T00:00:00Z`).toISOString().slice(0, 10) !== v.validUntil) throw new Error("invalid");
  const customer = v.customer as Record<string, unknown> | undefined;
  if (!customer) throw new Error("invalid");
  const content = {
    title: text(v.title, 200, true), items, discount: roundMoney(num(v.discount, 0, 100000000)), taxRate: roundMoney(num(v.taxRate, 0, 100)), currency: v.currency,
    notes: text(v.notes, 10000), terms: text(v.terms, 10000), validUntil: v.validUntil as string,
    customer: { name: text(customer.name, 200, true), address: text(customer.address, 500), phone: text(customer.phone, 50), email: text(customer.email, 254), taxId: text(customer.taxId, 80) },
  };
  const totals = quoteTotals(content);
  if (content.discount > totals.subtotal || totals.total > 100000000) throw new Error("invalid");
  if (content.customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(content.customer.email)) throw new Error("invalid");
  return content;
}

export function formatQuoteMoney(value: number, currency: string, locale: string) {
  return new Intl.NumberFormat(locale, { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currencyFromHeaders } from "@/lib/currency";
import { trackEvent } from "@/lib/events";
import { quoteDate, UUID_RE } from "@/lib/quotes/model";
import { defaultBusiness, quoteAccessDenied, quoteError, quoteOwner } from "@/lib/quotes/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await quoteOwner();
    if (!user) return quoteAccessDenied();
    const quotes = await db.quote.list(user.id);
    return NextResponse.json(quotes.map(({ id, number, customer, title, status, items, discount, taxRate, currency, createdAt }) => ({
      id, number, customerName: customer.name, title, status, items, discount, taxRate, currency, createdAt,
    })));
  } catch (error) {
    return quoteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await quoteOwner();
    if (!user) return quoteAccessDenied();
    const body = await request.json().catch(() => null);
    if (typeof body?.leadId !== "string" || !UUID_RE.test(body.leadId)) throw new Error("invalid");
    const [lead, profile] = await Promise.all([
      db.savedLead.findById({ where: { id: body.leadId, userId: user.id } }),
      db.businessProfile.get(user.id),
    ]);
    if (!lead) throw new Error("not_found");
    const country = request.headers.get("x-vercel-ip-country") ?? request.headers.get("cf-ipcountry");
    const business = profile ?? defaultBusiness(currencyFromHeaders(request.headers), country);
    let timezone = typeof body.timezone === "string" ? body.timezone : user.timezone ?? "UTC";
    try { timezone = new Intl.DateTimeFormat("en", { timeZone: timezone }).resolvedOptions().timeZone; } catch { timezone = "UTC"; }
    const valid = new Date(`${quoteDate(new Date(), timezone)}T00:00:00Z`);
    valid.setUTCDate(valid.getUTCDate() + business.defaultValidityDays);
    const quote = await db.quote.create(user.id, lead.id, {
      title: body.locale === "es" ? `Presupuesto para ${lead.name}`.slice(0, 200) : `Quote for ${lead.name}`.slice(0, 200),
      items: [], discount: 0, taxRate: business.taxRate, currency: business.currency,
      notes: "", terms: business.defaultTerms, validUntil: valid.toISOString().slice(0, 10),
      customer: { name: lead.name, address: lead.address ?? "", phone: lead.phone ?? "", email: "", taxId: "" },
    }, business, timezone);
    await trackEvent(user.id, "quote_created", { quote_id: quote.id });
    return NextResponse.json({ id: quote.id }, { status: 201 });
  } catch (error) {
    return quoteError(error);
  }
}

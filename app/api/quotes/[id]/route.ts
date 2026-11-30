import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { trackEvent } from "@/lib/events";
import { limitsForUser } from "@/lib/plans";
import { parseContent, quoteDate, UUID_RE } from "@/lib/quotes/model";
import { quoteAccessDenied, quoteError, quoteOwner } from "@/lib/quotes/server";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const user = await quoteOwner();
    if (!user) return quoteAccessDenied();
    if (!UUID_RE.test(params.id)) throw new Error("not_found");
    const quote = await db.quote.get(user.id, params.id);
    if (!quote) throw new Error("not_found");
    const business = quote.status === "draft" ? (await db.businessProfile.get(user.id)) ?? quote.business : quote.business;
    return NextResponse.json({ quote: { ...quote, business }, offer: user.messagePrefs.offer, tone: user.messagePrefs.tone });
  } catch (error) {
    return quoteError(error);
  }
}

export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const user = await quoteOwner();
    if (!user) return quoteAccessDenied();
    if (!UUID_RE.test(params.id)) throw new Error("not_found");
    const body = await request.json().catch(() => null);
    if (!Number.isSafeInteger(body?.revision) || body.revision < 1 || body.revision > 2147483647 ||
      !["save", "send", "revise", "negotiate", "lost", "keep"].includes(body.action)) throw new Error("invalid");
    const current = await db.quote.get(user.id, params.id);
    if (!current) throw new Error("not_found");

    let patch;
    if (body.action === "save" || body.action === "send") {
      const business = (await db.businessProfile.get(user.id)) ?? current.business;
      const content = parseContent(body.content);
      if (body.action === "send" && (!business.businessName || !content.items.length || content.validUntil < quoteDate(new Date(), current.validTimezone))) {
        throw new Error("invalid");
      }
      patch = { ...content, business };
    }
    const quote = await db.quote.ownerAction(user.id, params.id, body.revision, body.action, limitsForUser(user).activeLeads, patch);
    if (body.action === "send" && current.status === "draft" && quote.revision === body.revision + 1) {
      await trackEvent(user.id, "quote_sent", { quote_id: quote.id });
    }
    return NextResponse.json({ quote });
  } catch (error) {
    return quoteError(error);
  }
}

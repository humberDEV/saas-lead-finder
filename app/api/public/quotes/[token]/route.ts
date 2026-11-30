import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { trackEvent } from "@/lib/events";
import { sendQuoteAcceptedEmail } from "@/lib/email";
import { TOKEN_RE } from "@/lib/quotes/model";
import { quoteError } from "@/lib/quotes/server";

export async function POST(request: Request, props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  try {
    if (!TOKEN_RE.test(params.token)) throw new Error("not_found");
    const body = await request.json().catch(() => null);
    const action: unknown = body?.action;
    if (action !== "view" && action !== "accept" && action !== "reject") throw new Error("invalid");
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (action === "accept" && (name.length < 2 || name.length > 160)) throw new Error("invalid");
    const { quote, userId, changed, firstView } = await db.quote.publicAction(params.token, action, name);
    if (firstView) await trackEvent(userId, "quote_viewed", { quote_id: quote.id });
    if (changed && action !== "view") {
      await trackEvent(userId, action === "accept" ? "quote_accepted" : "quote_rejected", { quote_id: quote.id });
      if (action === "accept") {
        try {
          const owner = await db.user.findUnique({ where: { id: userId } });
          if (owner?.email) await sendQuoteAcceptedEmail(owner.email, quote, body.locale === "es" ? "es" : "en");
        } catch {
          console.error("[quotes] acceptance email could not be sent");
        }
      }
    }
    return NextResponse.json({ status: quote.status, acceptedAt: quote.acceptedAt, acceptedName: quote.acceptedName }, {
      headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
    });
  } catch (error) {
    return quoteError(error);
  }
}

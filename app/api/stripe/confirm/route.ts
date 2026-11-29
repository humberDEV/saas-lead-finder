import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { stripe } from "@/lib/stripe";
import { applyCheckoutSession } from "@/lib/billing";

/**
 * POST { sessionId } — called by /start when Stripe sends the buyer back.
 * Applies the Checkout Session right away so access does not wait for the
 * webhook (which may lag, or not reach a local dev server at all). Idempotent.
 */
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { sessionId } = await request.json().catch(() => ({}));
  if (typeof sessionId !== "string" || !sessionId.startsWith("cs_")) {
    return NextResponse.json({ error: "invalid_session" }, { status: 400 });
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.metadata?.clerkId !== userId) return NextResponse.json({ error: "forbidden" }, { status: 403 });
    if (session.status !== "complete") return NextResponse.json({ active: false, status: session.status });
    const active = await applyCheckoutSession(session);
    return NextResponse.json({ active });
  } catch (error: any) {
    console.error("[stripe/confirm]", error?.message);
    return NextResponse.json({ error: "confirm_failed" }, { status: 500 });
  }
}

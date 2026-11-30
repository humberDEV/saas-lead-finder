import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getOrCreateUser } from "@/lib/tokens";
import { getAccount } from "@/lib/team";
import { stripe, intervalOfPrice } from "@/lib/stripe";
import type { BillingSummary } from "@/lib/billing-summary";

export const dynamic = "force-dynamic";

/** Read the actual subscription amount, including legacy terms, from Stripe. */
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    if ((await getAccount(userId)).role === "member") return NextResponse.json({ error: "team_member" }, { status: 403 });
    const user = await getOrCreateUser(userId);
    let summary: BillingSummary = {
      amount: null, currency: null, interval: user.billingInterval, renewsAt: null,
      cancelAtPeriodEnd: false, subscribed: Boolean(user.stripeSubscriptionId),
    };
    if (user.stripeSubscriptionId) {
      const subscription = await stripe.subscriptions.retrieve(user.stripeSubscriptionId);
      const item = subscription.items.data[0];
      summary = {
        amount: item?.price.unit_amount == null ? null : item.price.unit_amount * (item.quantity ?? 1),
        currency: item?.price.currency ?? null,
        interval: intervalOfPrice(item?.price),
        renewsAt: item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
        subscribed: true,
      };
    }
    return NextResponse.json(summary, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "billing_unavailable" }, { status: 503 });
  }
}

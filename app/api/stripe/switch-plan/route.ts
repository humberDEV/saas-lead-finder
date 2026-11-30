import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { stripe, getPriceFor, intervalOfPrice, isBillingInterval } from "@/lib/stripe";
import { getOrCreateUser } from "@/lib/tokens";
import { getAccount } from "@/lib/team";
import { db } from "@/lib/db";
import { PLAN_ORDER, getPlanLimits, isTrialing, isPlanKey, limitsForUser, tokensAfterPlanSwitch, type PlanKey } from "@/lib/plans";
import { trackEvent } from "@/lib/events";

/**
 * Changes plan and/or billing interval of an existing subscription.
 *
 * - Upgrade, same interval: the prorated difference is charged today (`always_invoice`).
 * - Downgrade, same interval: the unused difference is credited to the next invoice.
 * - Different interval: Stripe restarts the billing period today and charges the new
 *   price right away, minus the unused part of the old one (any surplus stays as credit).
 * - Whatever is charged today uses `pending_if_incomplete`: if the payment fails the
 *   subscription stays as it was.
 * - During the trial nothing is charged; the new price starts when the trial ends.
 * - Searches already used in the period stay used, so changing plan never refills them.
 * - Changing anything moves a legacy (`v1`) subscriber to current terms.
 */
export async function POST(request: Request) {
  const { userId: clerkId } = await auth();
  if (!clerkId) return new NextResponse("Unauthorized", { status: 401 });

  const body = await request.json().catch(() => null);
  const planKey = body?.planKey;
  if (!isPlanKey(planKey) || (body?.interval !== undefined && !isBillingInterval(body.interval))) {
    return NextResponse.json({ error: "planKey required" }, { status: 400 });
  }

  // Teammates work on the owner's plan: billing stays with the owner.
  if ((await getAccount(clerkId)).role === "member") return NextResponse.json({ error: "team_member" }, { status: 403 });
  const user = await getOrCreateUser(clerkId);
  if (!user.stripeSubscriptionId) {
    return NextResponse.json({ error: "No active subscription" }, { status: 400 });
  }

  const previousPlan = user.plan ?? "free";

  // ── Cancel → schedule downgrade to free at period end ──────────────────────
  // The user keeps their plan until the period ends; `customer.subscription.deleted`
  // then downgrades them in the webhook.
  if (planKey === "free") {
    await stripe.subscriptions.update(user.stripeSubscriptionId, { cancel_at_period_end: true });
    await trackEvent(user.id, "subscription_cancelled", { previousPlan }).catch(() => {});
    return NextResponse.json({ ok: true, plan: previousPlan, scheduled: true });
  }

  const subscription = await stripe.subscriptions.retrieve(user.stripeSubscriptionId);
  const item = subscription.items.data[0];
  if (!item) return NextResponse.json({ error: "Subscription item not found" }, { status: 400 });

  // The interval Stripe actually bills is the source of truth (legacy rows may default to monthly).
  const currentInterval = intervalOfPrice(item.price);
  const interval = isBillingInterval(body.interval) ? body.interval : currentInterval;
  const priceId = getPriceFor(planKey, interval);
  if (!priceId) return NextResponse.json({ error: "Invalid plan" }, { status: 400 });

  const unchanged = planKey === previousPlan && (item.price.id === priceId || (interval === currentInterval && user.pricingVersion === "v1"));
  if (unchanged) {
    if (subscription.cancel_at_period_end) await stripe.subscriptions.update(subscription.id, { cancel_at_period_end: false });
    return NextResponse.json({ ok: true, plan: planKey });
  }

  const intervalChanged = interval !== currentInterval;
  const trialing = isTrialing(user) || subscription.status === "trialing";
  // Upgrades and interval changes are charged today; downgrades leave a credit for the next invoice.
  const chargesNow = !trialing && (intervalChanged || PLAN_ORDER.indexOf(planKey) > PLAN_ORDER.indexOf(previousPlan as PlanKey));
  const updated = await stripe.subscriptions.update(subscription.id, {
    items: [{ id: item.id, price: priceId }],
    proration_behavior: chargesNow ? "always_invoice" : "create_prorations",
    // Apply the change only if today's payment goes through.
    payment_behavior: chargesNow ? "pending_if_incomplete" : "allow_incomplete",
  });
  if (updated.pending_update) {
    await trackEvent(user.id, "plan_change_payment_failed", { from: previousPlan, to: planKey, interval }).catch(() => {});
    return NextResponse.json({ error: "payment_failed" }, { status: 402 });
  }
  // Metadata is not allowed together with pending updates, so it goes in a second call.
  // The webhook reads `planKey` from here.
  await stripe.subscriptions.update(subscription.id, {
    cancel_at_period_end: false,
    metadata: { clerkId, planKey, billingInterval: interval },
  });

  // Optimistic DB update; the webhook does the same and is idempotent.
  // Mid-trial the remaining trial searches stay as they are.
  const tokens = tokensAfterPlanSwitch(user.tokens, limitsForUser(user).searches, getPlanLimits(planKey, "v2").searches);
  await db.user.update({
    where: { clerkId },
    data: { plan: planKey, ...(trialing ? {} : { tokens }) },
  });
  await db.user.setBillingInterval(clerkId, interval);
  if (user.pricingVersion === "v1") await db.user.setPricingVersion(clerkId, "v2");

  await trackEvent(user.id, "plan_changed", { from: previousPlan, to: planKey, interval }).catch(() => {});

  return NextResponse.json({ ok: true, plan: planKey, interval, chargedNow: chargesNow });
}

import type Stripe from "stripe";
import { stripe, isBillingInterval } from "./stripe";
import { db } from "./db";
import { getPlanLimits, isPlanKey, isTrialing, limitsForUser, tokensAfterPlanSwitch, type BillingInterval } from "./plans";
import { trackEvent } from "./events";

/**
 * Applies a subscription to the user. Tokens are refilled only when something that
 * changes the allowance happens (new subscription, plan change, trial start or end),
 * never on unrelated `subscription.updated` events such as a card change.
 */
export async function upgradeUser(
  clerkId: string,
  planKey: string,
  subscriptionId: string,
  opts: { trialEnd?: number | null; fromCheckout?: boolean; interval?: BillingInterval } = {}
) {
  if (!isPlanKey(planKey) || planKey === "free") return;
  const planConfig = { plan: planKey };

  const user = await db.user.findUnique({ where: { clerkId } });
  const previousPlan = user?.plan ?? "free";
  // A real plan change (or a new subscription) moves the user to current terms.
  // Unrelated updates keep a legacy subscriber on legacy limits.
  const planChanged = previousPlan !== planConfig.plan;
  const version = planChanged ? "v2" : user?.pricingVersion ?? "v2";

  const trialEndsAt = opts.trialEnd ? new Date(opts.trialEnd * 1000).toISOString() : null;
  const trialing = Boolean(trialEndsAt) && new Date(trialEndsAt!).getTime() > Date.now();
  const wasTrialing = user ? isTrialing(user) : false;
  // Switching plan mid-trial keeps the remaining trial searches (no refills by toggling plans).
  const refill = (planChanged && !(trialing && wasTrialing)) || Boolean(opts.fromCheckout) || trialing !== wasTrialing || !user?.stripeSubscriptionId;
  const limits = getPlanLimits(planConfig.plan, version, trialing);
  // A paid plan changed in place (same subscription, no trial involved): keep what was used.
  const inPlaceSwitch = Boolean(user) && planChanged && !opts.fromCheckout && !trialing && !wasTrialing && user!.stripeSubscriptionId === subscriptionId;
  const tokens = inPlaceSwitch ? tokensAfterPlanSwitch(user!.tokens, limitsForUser(user!).searches, limits.searches) : limits.searches;

  await db.user.update({
    where: { clerkId },
    data: {
      plan: planConfig.plan,
      stripe_subscription_id: subscriptionId,
      ...(inPlaceSwitch ? { tokens } : refill ? { tokens, tokens_reset_at: new Date().toISOString() } : {}),
    },
  });
  if (planChanged && user?.pricingVersion === "v1") {
    await db.user.setPricingVersion(clerkId, "v2");
  }
  if (opts.interval && opts.interval !== user?.billingInterval) {
    await db.user.setBillingInterval(clerkId, opts.interval);
  }
  if (trialing) {
    await db.user.setTrial(clerkId, { trial_ends_at: trialEndsAt, trial_used_at: user?.trialUsedAt ?? new Date().toISOString() });
  } else if (user?.trialEndsAt && !trialing) {
    await db.user.setTrial(clerkId, { trial_ends_at: null });
  }

  if (user) {
    if (trialing && !wasTrialing) {
      await trackEvent(user.id, "trial_started", { planKey, trialEndsAt });
    }
    if (previousPlan === "free") {
      await trackEvent(user.id, "subscription_started", {
        planKey,
        trial: trialing,
        utm_source: (user as any).utmSource ?? null,
        utm_campaign: (user as any).utmCampaign ?? null,
        utm_term: (user as any).utmTerm ?? null,
      });
    } else if (previousPlan !== planKey) {
      await trackEvent(user.id, "plan_changed", { from: previousPlan, to: planKey, trial: trialing });
    }
  }
}

/** +50 bonus searches to both sides, once, on the referred user's first real payment. */
export async function rewardReferral(userId: string) {
  const paidUser = await db.user.findUnique({ where: { id: userId } });
  if (!paidUser?.referredBy) return;
  const referral = await db.referral.findUnpaidByReferredUser(paidUser.id).catch(() => null);
  if (!referral || referral.referrerUserId === paidUser.id) return;
  await Promise.all([
    db.user.update({ where: { id: paidUser.id }, data: { bonus_tokens: { increment: 50 } } }),
    db.user.update({ where: { id: referral.referrerUserId }, data: { bonus_tokens: { increment: 50 } } }),
    db.referral.markPaid(referral.id),
  ]);
  await trackEvent(paidUser.id, "referral_rewarded", { referrerId: referral.referrerUserId }).catch(() => {});
}

/**
 * Grants access from a completed Checkout Session: paid, or a trial with nothing due today.
 * Used by the webhook and by /api/stripe/confirm (so access does not wait for the webhook).
 * Idempotent. Returns whether access was granted.
 */
export async function applyCheckoutSession(session: Stripe.Checkout.Session, stripeEventId?: string): Promise<boolean> {
  // Completing Checkout is not proof that a delayed payment has settled.
  const trialCheckout = session.payment_status === "no_payment_required" && session.mode === "subscription";
  if (session.payment_status !== "paid" && !trialCheckout) return false;
  const clerkId = session.metadata?.clerkId;
  const planKey = session.metadata?.planKey;
  const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (!clerkId || !planKey || !subscriptionId) return false;

  let trialEnd: number | null = null;
  if (trialCheckout) {
    const subscription = await stripe.subscriptions.retrieve(subscriptionId).catch(() => null);
    trialEnd = subscription?.status === "trialing" ? subscription.trial_end : null;
    if (!trialEnd) return false; // nothing paid and no trial: no access
  }

  const before = await db.user.findUnique({ where: { clerkId } });
  const alreadyApplied = before?.stripeSubscriptionId === subscriptionId && before.plan === planKey;
  const interval = isBillingInterval(session.metadata?.interval) ? (session.metadata!.interval as BillingInterval) : "monthly";
  if (!alreadyApplied) await upgradeUser(clerkId, planKey, subscriptionId, { trialEnd, fromCheckout: true, interval });

  const paidUser = await db.user.findUnique({ where: { clerkId } });
  if (paidUser && !alreadyApplied) {
    await trackEvent(paidUser.id, "checkout_completed", {
      stripeEventId: stripeEventId ?? null,
      checkoutSessionId: session.id,
      stripeCustomerId: typeof session.customer === "string" ? session.customer : session.customer?.id,
      subscriptionId,
      planKey,
      interval,
      trial: Boolean(trialEnd),
      paymentStatus: session.payment_status,
      amountTotal: session.amount_total,
      currency: session.currency,
    }).catch(() => {});
    // Referral credit only for real money; trials earn it on their first invoice.
    if (session.payment_status === "paid") await rewardReferral(paidUser.id);
  }
  return true;
}

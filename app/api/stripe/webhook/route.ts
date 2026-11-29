import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { stripe, intervalOfPrice, isBillingInterval } from "@/lib/stripe";
import { db, PLAN_LIMITS } from "@/lib/db";
import { getPlanLimits, isPlanKey, isTrialing, limitsForUser, type BillingInterval } from "@/lib/plans";
import { trackEvent } from "@/lib/events";
import { sendAdminRiskAlertEmail, sendPaymentFailedEmail, sendPaymentReceiptEmail, sendTrialEndingEmail } from "@/lib/email";
import type Stripe from "stripe";

export const runtime = "nodejs";

// Disable body parsing so we can verify the raw Stripe signature
export const dynamic = "force-dynamic";

function getInvoiceSubscriptionId(invoice: Stripe.Invoice) {
  const legacySubscription = (
    invoice as Stripe.Invoice & {
      subscription?: string | Stripe.Subscription | null;
    }
  ).subscription;
  const subscription =
    legacySubscription ?? invoice.parent?.subscription_details?.subscription;
  return typeof subscription === "string" ? subscription : subscription?.id ?? null;
}

/**
 * Applies a subscription to the user. Tokens are refilled only when something that
 * changes the allowance happens (new subscription, plan change, trial start or end),
 * never on unrelated `subscription.updated` events such as a card change.
 */
async function upgradeUser(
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

  await db.user.update({
    where: { clerkId },
    data: {
      plan: planConfig.plan,
      stripe_subscription_id: subscriptionId,
      ...(refill ? { tokens: limits.searches, tokens_reset_at: new Date().toISOString() } : {}),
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
async function rewardReferral(userId: string) {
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

async function downgradeUser(stripeCustomerId: string) {
  const user = await db.user.findByStripeCustomerId(stripeCustomerId);
  if (!user) return;

  // The third-failure handler downgrades immediately. The later Stripe
  // subscription.deleted webhook must therefore be a no-op.
  if (user.plan === "free" && !user.stripeSubscriptionId) return;

  const previousPlan = user.plan;

  await db.user.update({
    where: { clerkId: user.clerkId },
    data: {
      plan: "free",
      tokens: PLAN_LIMITS["free"],
      tokens_reset_at: new Date().toISOString(),
      stripe_subscription_id: null,
    },
  });

  await trackEvent(user.id, "subscription_cancelled", { previousPlan });
}

export async function POST(request: Request) {
  const body = await request.text();
  const signature = (await headers()).get("stripe-signature");

  if (!signature) {
    return new NextResponse("Missing stripe-signature header", { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (err: any) {
    console.error("[stripe/webhook] Signature verification failed:", err.message);
    return new NextResponse(`Webhook Error: ${err.message}`, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        // Completing Checkout is not proof that a delayed payment has settled.
        // Grant access once Stripe marks it paid, or when nothing is due today (7-day trial).
        const trialCheckout = session.payment_status === "no_payment_required" && session.mode === "subscription";
        if (session.payment_status !== "paid" && !trialCheckout) break;
        const clerkId = session.metadata?.clerkId;
        const planKey = session.metadata?.planKey;
        const subscriptionId = session.subscription as string;

        if (clerkId && planKey && subscriptionId) {
          let trialEnd: number | null = null;
          if (trialCheckout) {
            const subscription = await stripe.subscriptions.retrieve(subscriptionId).catch(() => null);
            trialEnd = subscription?.status === "trialing" ? subscription.trial_end : null;
            if (!trialEnd) break; // nothing paid and no trial: do not grant access
          }
          const interval = isBillingInterval(session.metadata?.interval) ? session.metadata!.interval as BillingInterval : "monthly";
          await upgradeUser(clerkId, planKey, subscriptionId, { trialEnd, fromCheckout: true, interval });

          const paidUser = await db.user.findUnique({ where: { clerkId } });
          if (paidUser) {
            await trackEvent(paidUser.id, "checkout_completed", {
              stripeEventId: event.id,
              checkoutSessionId: session.id,
              stripeCustomerId: typeof session.customer === "string" ? session.customer : session.customer?.id,
              subscriptionId,
              planKey,
              trial: Boolean(trialEnd),
              paymentStatus: session.payment_status,
              amountTotal: session.amount_total,
              currency: session.currency,
            }).catch(() => {});
            // Referral credit only for real money; trials earn it on their first invoice.
            if (session.payment_status === "paid") await rewardReferral(paidUser.id);
          }
        }
        break;
      }

      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        const clerkId = subscription.metadata?.clerkId;
        const planKey = subscription.metadata?.planKey;

        // Only act if active/trialing, and metadata is present
        if (
          clerkId &&
          planKey &&
          (subscription.status === "active" || subscription.status === "trialing")
        ) {
          await upgradeUser(clerkId, planKey, subscription.id, {
            trialEnd: subscription.status === "trialing" ? subscription.trial_end : null,
            interval: intervalOfPrice(subscription.items.data[0]?.price),
          });
        }
        break;
      }

      case "customer.subscription.trial_will_end": {
        // Stripe sends this 3 days before the first charge: remind the user (fewer disputes).
        const subscription = event.data.object as Stripe.Subscription;
        const user = await db.user.findByStripeCustomerId(subscription.customer as string);
        if (!user || !subscription.trial_end) break;
        await trackEvent(user.id, "trial_will_end", { trialEnd: subscription.trial_end }).catch(() => {});
        const item = subscription.items.data[0];
        const price = item?.price;
        if (user.email && price?.unit_amount) {
          const amount = new Intl.NumberFormat("es-ES", { style: "currency", currency: price.currency.toUpperCase() }).format(price.unit_amount / 100);
          const date = new Date(subscription.trial_end * 1000).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
          const sent = await sendTrialEndingEmail(user.email, {
            name: user.name,
            amount,
            date,
            plan: user.plan,
            subscriptionId: subscription.id,
            manageUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? "https://huntly.app"}/settings`,
          });
          if (sent) await trackEvent(user.id, "trial_reminder_email_sent", { subscriptionId: subscription.id }).catch(() => {});
        }
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        await downgradeUser(subscription.customer as string);
        break;
      }

      case "invoice.paid": {
        // Subscription renewed successfully → reset tokens to plan limit
        const invoice = event.data.object as Stripe.Invoice;
        // Only act on subscription invoices (not one-off charges)
        if (!getInvoiceSubscriptionId(invoice)) break;

        const user = await db.user.findByStripeCustomerId(invoice.customer as string);
        if (!user) break;

        // Skip if user is already on free (shouldn't happen, but guard)
        if (user.plan === "free") break;
        // The $0 invoice that opens a trial is not a payment: the trial allowance stands.
        if (invoice.amount_paid === 0) break;

        const convertedFromTrial = Boolean(user.trialEndsAt);
        if (convertedFromTrial) {
          await db.user.setTrial(user.clerkId, { trial_ends_at: null });
          await trackEvent(user.id, "trial_converted", { plan: user.plan, amountPaid: invoice.amount_paid, currency: invoice.currency }).catch(() => {});
        }
        await rewardReferral(user.id).catch(() => {});

        const limit = limitsForUser({ ...user, trialEndsAt: null }).searches;
        await db.user.update({
          where: { clerkId: user.clerkId },
          data: {
            tokens: limit,
            tokens_reset_at: new Date().toISOString(),
          },
        });
        await trackEvent(user.id, "tokens_reset", { plan: user.plan, tokens: limit }).catch(() => {});
        await trackEvent(user.id, "payment_recovered", {
          invoiceId: invoice.id,
          amountPaid: invoice.amount_paid,
          currency: invoice.currency,
        }).catch(() => {});

        const email = invoice.customer_email ?? user.email;
        if (email && invoice.hosted_invoice_url) {
          const amount = new Intl.NumberFormat("es-ES", {
            style: "currency",
            currency: invoice.currency.toUpperCase(),
          }).format(invoice.amount_paid / 100);
          const sent = await sendPaymentReceiptEmail(email, {
            name: user.name,
            amount,
            invoiceUrl: invoice.hosted_invoice_url,
            invoicePdfUrl: invoice.invoice_pdf,
            invoiceId: invoice.id,
          });
          if (sent) {
            await trackEvent(user.id, "payment_receipt_email_sent", {
              stripeEventId: event.id,
              invoiceId: invoice.id,
            }).catch(() => {});
          }
        }
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId =
          typeof invoice.customer === "string" ? invoice.customer : invoice.customer?.id;
        if (!customerId) break;

        const user = await db.user.findByStripeCustomerId(customerId);
        if (!user) {
          console.warn("[stripe/webhook] Payment failed for unknown customer:", customerId);
          break;
        }

        const attemptCount = invoice.attempt_count ?? 1;
        await trackEvent(user.id, "payment_failed", {
          stripeEventId: event.id,
          invoiceId: invoice.id,
          attemptCount,
          amountDue: invoice.amount_due,
          currency: invoice.currency,
          nextPaymentAttempt: invoice.next_payment_attempt,
        }).catch(() => {});

        // Stripe can retry the webhook. Resend's key prevents duplicate emails
        // for the same invoice attempt while allowing a later failed attempt.
        // One reminder per invoice, exactly on the second failed attempt. Later
        // retries are still tracked but don't consume email quota.
        if (attemptCount === 2) {
          const email = invoice.customer_email ?? user.email;
          const paymentUrl = invoice.hosted_invoice_url ?? `${process.env.NEXT_PUBLIC_APP_URL ?? "https://tryhuntly.com"}/es/settings`;
          if (email) {
            const amount = new Intl.NumberFormat("es-ES", {
              style: "currency",
              currency: invoice.currency.toUpperCase(),
            }).format(invoice.amount_due / 100);
            const sent = await sendPaymentFailedEmail(email, {
              name: user.name,
              paymentUrl,
              amount,
              attemptCount,
              invoiceId: invoice.id,
            });
            if (sent) {
              await trackEvent(user.id, "payment_failed_email_sent", {
                stripeEventId: event.id,
                invoiceId: invoice.id,
                attemptCount,
              }).catch(() => {});
            }
          }
        }

        if (attemptCount >= 3) {
          const subscriptionId = getInvoiceSubscriptionId(invoice);
          if (subscriptionId) {
            await stripe.subscriptions.cancel(
              subscriptionId,
              {},
              { idempotencyKey: `cancel-after-third-failure/${invoice.id}` }
            );
            await downgradeUser(customerId);
            await trackEvent(user.id, "subscription_cancelled_nonpayment", {
              stripeEventId: event.id,
              invoiceId: invoice.id,
              subscriptionId,
              attemptCount,
            }).catch(() => {});
          }
        }
        break;
      }

      case "charge.dispute.created":
      case "charge.dispute.closed": {
        const dispute = event.data.object as Stripe.Dispute;
        if (event.type === "charge.dispute.created") {
          await sendAdminRiskAlertEmail("dispute", event.id, dispute.id, dispute.livemode);
        }
        const chargeId = typeof dispute.charge === "string" ? dispute.charge : dispute.charge?.id;
        if (!chargeId) break;
        const charge = await stripe.charges.retrieve(chargeId);
        const customerId = typeof charge.customer === "string" ? charge.customer : charge.customer?.id;
        if (!customerId) break;
        const user = await db.user.findByStripeCustomerId(customerId);
        if (!user) break;
        await trackEvent(
          user.id,
          event.type === "charge.dispute.created" ? "dispute_opened" : "dispute_closed",
          {
            stripeEventId: event.id,
            disputeId: dispute.id,
            chargeId,
            paymentIntentId:
              typeof dispute.payment_intent === "string"
                ? dispute.payment_intent
                : dispute.payment_intent?.id,
            reason: dispute.reason,
            status: dispute.status,
            amount: dispute.amount,
            currency: dispute.currency,
            evidenceDueBy: dispute.evidence_details?.due_by ?? null,
          }
        ).catch(() => {});
        break;
      }

      case "radar.early_fraud_warning.created": {
        const warning = event.data.object as Stripe.Radar.EarlyFraudWarning;
        await sendAdminRiskAlertEmail("early_fraud_warning", event.id, warning.id, warning.livemode);
        const chargeId = typeof warning.charge === "string" ? warning.charge : warning.charge.id;
        const charge = await stripe.charges.retrieve(chargeId);
        const customerId = typeof charge.customer === "string" ? charge.customer : charge.customer?.id;
        if (!customerId) break;
        const user = await db.user.findByStripeCustomerId(customerId);
        if (!user) break;
        await trackEvent(user.id, "early_fraud_warning", {
          stripeEventId: event.id,
          warningId: warning.id,
          chargeId,
          actionable: warning.actionable,
          fraudType: warning.fraud_type,
        }).catch(() => {});
        break;
      }

      default:
        // Ignore other events
        break;
    }
  } catch (err: any) {
    console.error("[stripe/webhook] Handler error:", err.message);
    return new NextResponse("Internal Server Error", { status: 500 });
  }

  return NextResponse.json({ received: true });
}

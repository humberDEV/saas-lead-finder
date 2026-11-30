import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { auth, currentUser } from "@clerk/nextjs/server";
import { stripe, getPriceFor, isBillingInterval } from "@/lib/stripe";
import { getOrCreateUser } from "@/lib/tokens";
import { getAccount } from "@/lib/team";
import { db } from "@/lib/db";
import { trackEvent } from "@/lib/events";
import { minilyticsMetadata } from "@/lib/minilytics";
import { TRIAL_DAYS } from "@/lib/plans";

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  const { planKey, coupon, source, interval: rawInterval } = await request.json();
  const interval = isBillingInterval(rawInterval) ? rawInterval : "monthly";
  const priceId = getPriceFor(planKey, interval);
  if (!priceId) {
    return NextResponse.json({ error: "Plan inválido" }, { status: 400 });
  }

  if ((await getAccount(userId)).role === "member") return NextResponse.json({ error: "team_member" }, { status: 403 });

  const [user, clerkUser] = await Promise.all([
    getOrCreateUser(userId),
    currentUser(),
  ]);

  const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? user.email ?? undefined;

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const cookieStore = await cookies();
  const attribution = minilyticsMetadata(cookieStore);

  // Reusar customer de Stripe. Si el ID guardado es de otra cuenta (ej. al cambiar
  // de producción a test) Stripe lanza "No such customer" — creamos uno nuevo.
  let stripeCustomerId = user.stripeCustomerId ?? undefined;
  if (stripeCustomerId) {
    try {
      await stripe.customers.retrieve(stripeCustomerId);
    } catch {
      stripeCustomerId = undefined;
    }
  }
  if (!stripeCustomerId) {
    const customer = await stripe.customers.create({
      email,
      metadata: { clerkId: userId },
    });
    stripeCustomerId = customer.id;
    await db.user.update({
      where: { clerkId: userId },
      data: { stripe_customer_id: stripeCustomerId },
    });
  }

  // One 7-day trial per account, only for people who never subscribed.
  const trial = !user.trialUsedAt && !user.stripeSubscriptionId && user.plan === "free";

  const session = await stripe.checkout.sessions.create({
    customer: stripeCustomerId,
    client_reference_id: userId,
    mode: "subscription",
    line_items: [{ price: priceId, quantity: 1 }],
    // Adaptive Pricing: Stripe shows the price in the buyer's local currency
    // (MXN, COP, EUR…) and converts. Also needs to be on in Dashboard → Settings → Adaptive Pricing.
    adaptive_pricing: { enabled: true },
    billing_address_collection: "auto",
    customer_update: { name: "auto", address: "auto" },
    ...(coupon ? { discounts: [{ coupon }] } : { allow_promotion_codes: true }),
    // /start confirms the session immediately (no waiting for the webhook).
    success_url: `${baseUrl}/start?activated=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: user.plan === "free" ? `${baseUrl}/start` : `${baseUrl}/pricing`,
    metadata: {
      clerkId: userId,
      planKey,
      interval,
      ...attribution,
      datafast_visitor_id: cookieStore.get("datafast_visitor_id")?.value ?? "",
      datafast_session_id: cookieStore.get("datafast_session_id")?.value ?? "",
    },
    // Card always collected, also for the trial (charged on day 8 unless cancelled).
    payment_method_collection: "always",
    subscription_data: {
      metadata: { clerkId: userId, planKey, interval, trial: trial ? "1" : "0", ...attribution },
      ...(trial
        ? {
            trial_period_days: TRIAL_DAYS,
            trial_settings: { end_behavior: { missing_payment_method: "cancel" as const } },
          }
        : {}),
    },
  });

  // Track checkout started
  await db.user.update({
    where: { clerkId: userId },
    data: { checkout_started_at: new Date().toISOString() },
  }).catch(() => {});
  await trackEvent(user.id, "checkout_started", {
    planKey,
    fromPlan: user.plan,
    interval,
    trial,
    source: typeof source === "string" ? source.slice(0, 60) : null,
    checkoutSessionId: session.id,
    stripeCustomerId,
  }).catch(() => {});

  return NextResponse.json({ url: session.url, trial });
}

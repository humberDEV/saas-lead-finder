import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { auth, currentUser } from "@clerk/nextjs/server";
import { stripe, STRIPE_PLANS } from "@/lib/stripe";
import { getOrCreateUser } from "@/lib/tokens";
import { db } from "@/lib/db";
import { trackEvent } from "@/lib/events";
import { minilyticsMetadata } from "@/lib/minilytics";

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  const { planKey, coupon, source } = await request.json();
  const planConfig = STRIPE_PLANS[planKey];
  if (!planConfig) {
    return NextResponse.json({ error: "Plan inválido" }, { status: 400 });
  }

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

  const session = await stripe.checkout.sessions.create({
    customer: stripeCustomerId,
    client_reference_id: userId,
    mode: "subscription",
    line_items: [{ price: planConfig.priceId, quantity: 1 }],
    // Adaptive Pricing: Stripe shows the price in the buyer's local currency
    // (MXN, COP, EUR…) and converts. Also needs to be on in Dashboard → Settings → Adaptive Pricing.
    adaptive_pricing: { enabled: true },
    billing_address_collection: "auto",
    customer_update: { name: "auto", address: "auto" },
    ...(coupon ? { discounts: [{ coupon }] } : { allow_promotion_codes: true }),
    success_url: `${baseUrl}/dashboard?upgraded=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/pricing`,
    metadata: {
      clerkId: userId,
      planKey,
      ...attribution,
      datafast_visitor_id: cookieStore.get("datafast_visitor_id")?.value ?? "",
      datafast_session_id: cookieStore.get("datafast_session_id")?.value ?? "",
    },
    subscription_data: {
      metadata: { clerkId: userId, planKey, ...attribution },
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
    source: typeof source === "string" ? source.slice(0, 60) : null,
    checkoutSessionId: session.id,
    stripeCustomerId,
  }).catch(() => {});

  return NextResponse.json({ url: session.url });
}

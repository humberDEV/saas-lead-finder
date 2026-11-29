import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { getOrCreateUser } from "@/lib/tokens";
import { db } from "@/lib/db";
import { trackEvent } from "@/lib/events";
import { getDemoQuotaForUser } from "@/lib/demo-quota";
import { limitsForUser } from "@/lib/plans";
import { currencyFromHeaders } from "@/lib/currency";

export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  try {
    const clerkUser = await currentUser();
    const email = clerkUser?.emailAddresses?.[0]?.emailAddress ?? undefined;
    const name = clerkUser?.firstName
      ? [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ")
      : undefined;

    const cookieStore = await cookies();
    const referralCode = cookieStore.get("huntly_ref")?.value ?? undefined;

    const user = await getOrCreateUser(userId, { email, name, referralCode });

    // Update last_login_at + track login (at most once per session via client cache)
    await db.user.update({
      where: { clerkId: userId },
      data: { last_login_at: new Date().toISOString() },
    }).catch(() => {});

    await trackEvent(user.id, "user_logged_in").catch(() => {});

    const demoQuota = await getDemoQuotaForUser(
      user.id,
      user.plan ?? "free",
      user.tokensResetAt,
      user.pricingVersion,
      user.trialEndsAt
    );
    const limits = limitsForUser(user);

    return NextResponse.json({
      remaining: user.tokens,
      bonusTokens: user.bonusTokens,
      totalRemaining: user.tokens + user.bonusTokens,
      plan: user.plan,
      demoQuota,
      limits,
      currency: currencyFromHeaders(request.headers),
      trial: {
        endsAt: limits.trialing ? user.trialEndsAt : null,
        // One trial per account, only for people who never subscribed (mirrors /api/stripe/checkout).
        eligible: !user.trialUsedAt && !user.stripeSubscriptionId && user.plan === "free",
      },
    });
  } catch {
    return NextResponse.json({ remaining: null, plan: "free" });
  }
}

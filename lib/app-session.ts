import { currencyFromHeaders } from "./currency";
import { limitsForUser } from "./plans";
import type { getOrCreateUser } from "./tokens";

/** Serializable account data shared by the shell and the credits endpoint. */
export function appSession(user: Awaited<ReturnType<typeof getOrCreateUser>>, headers: Headers) {
  const limits = limitsForUser(user);
  return {
    remaining: Number(user.tokens),
    bonusTokens: Number(user.bonusTokens),
    plan: user.plan as string,
    limits,
    currency: currencyFromHeaders(headers),
    billingInterval: user.billingInterval,
    hasSubscription: Boolean(user.stripeSubscriptionId),
    emailDigest: user.emailDigest,
    messagePrefs: user.messagePrefs,
    trial: {
      endsAt: limits.trialing ? user.trialEndsAt : null,
      eligible: !user.trialUsedAt && !user.stripeSubscriptionId && user.plan === "free",
    },
  };
}

export type AppSession = ReturnType<typeof appSession>;

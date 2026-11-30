import { currencyFromHeaders } from "./currency";
import { limitsForUser } from "./plans";
import type { getOrCreateUser } from "./tokens";

/** Serializable account data shared by the shell and the credits endpoint. */
type User = Awaited<ReturnType<typeof getOrCreateUser>>;

/**
 * `user` is the account whose plan and searches are used (the owner, for a teammate);
 * `actor` is the person signed in (their own message and email preferences).
 */
export function appSession(user: User, headers: Headers, actor: User = user, role: "owner" | "member" | null = null) {
  const limits = limitsForUser(user);
  return {
    remaining: Number(user.tokens),
    bonusTokens: Number(user.bonusTokens),
    plan: user.plan as string,
    limits,
    currency: currencyFromHeaders(headers),
    billingInterval: user.billingInterval,
    hasSubscription: role !== "member" && Boolean(user.stripeSubscriptionId),
    emailDigest: actor.emailDigest,
    messagePrefs: actor.messagePrefs,
    /** Agency team: "owner", "member" or null; and the signed-in person's id (for "Míos"). */
    teamRole: role,
    actorId: actor.id as string,
    teamOwnerName: role === "member" ? (user.name ?? user.email ?? null) as string | null : null,
    trial: {
      endsAt: limits.trialing ? user.trialEndsAt : null,
      eligible: !user.trialUsedAt && !user.stripeSubscriptionId && user.plan === "free",
    },
  };
}

export type AppSession = ReturnType<typeof appSession>;

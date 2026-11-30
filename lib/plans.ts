/**
 * Plans: single source of truth for limits, prices and CRM features.
 *
 * Pricing versions
 * - "v2" (current, Nov 2026): no free searches · 7-day card trial on any paid plan ·
 *   Go 50 · Pro 150 · Agency 250 searches a month.
 * - "v1" (legacy): subscribers before the change keep their terms. Set per user in
 *   `users.pricing_version` (see docs/sql/2026-11-crm-plans.sql). A legacy user who
 *   changes plan moves to v2.
 *
 * Prices (USD): monthly billing 12 / 22 / 32, annual billing 9 / 19 / 29 per month.
 * New Stripe prices live in STRIPE_PRICE_<PLAN>_<MONTHLY|ANNUAL>.
 * Legacy env vars hold the old prices that current subscribers stay on. Never rename them:
 *   go → STRIPE_GO_PRICE_ID · pro → STRIPE_STARTER_PRICE_ID · agency → STRIPE_PRO_PRICE_ID
 */

export type BillingInterval = "monthly" | "annual";

export type PlanKey = "free" | "go" | "pro" | "agency";
export type PricingVersion = "v1" | "v2";

export interface PlanConfig {
  key: PlanKey;
  displayName: string;
  /** Legacy env var: the old monthly price current subscribers are on (empty for free). */
  priceEnvVar: string;
  /** Env vars for the current prices, per billing interval. */
  priceEnv: Record<BillingInterval, string>;
  /** Searches per billing cycle. Free: total, never renewed. */
  searches: number;
  /** Price per month when billed monthly. */
  priceMonthly: number;
  /** Price per month when billed yearly (charged as 12 × this). */
  priceAnnual: number;
  /** Max saved leads that are still open (not won or discarded). -1 = no cap. */
  activeLeads: number;
  /** Follow-ups, activity log, deal value, pipeline total, templates, CSV export. */
  proCrm: boolean;
}

export const PLANS: Record<PlanKey, PlanConfig> = {
  free: {
    key: "free",
    displayName: "Free",
    priceEnvVar: "",
    priceEnv: { monthly: "", annual: "" },
    searches: 0, // no free searches: new users start the 7-day trial
    priceMonthly: 0,
    priceAnnual: 0,
    activeLeads: 0,
    proCrm: false,
  },
  go: {
    key: "go",
    displayName: "Go",
    priceEnvVar: "STRIPE_GO_PRICE_ID",
    priceEnv: { monthly: "STRIPE_PRICE_GO_MONTHLY", annual: "STRIPE_PRICE_GO_ANNUAL" },
    searches: 50,
    priceMonthly: 12,
    priceAnnual: 9,
    activeLeads: 50,
    proCrm: false,
  },
  pro: {
    key: "pro",
    displayName: "Pro",
    priceEnvVar: "STRIPE_STARTER_PRICE_ID", // legacy env var name — do not rename
    priceEnv: { monthly: "STRIPE_PRICE_PRO_MONTHLY", annual: "STRIPE_PRICE_PRO_ANNUAL" },
    searches: 150,
    priceMonthly: 22,
    priceAnnual: 19,
    activeLeads: -1,
    proCrm: true,
  },
  agency: {
    key: "agency",
    displayName: "Agency",
    priceEnvVar: "STRIPE_PRO_PRICE_ID", // legacy env var name — do not rename
    priceEnv: { monthly: "STRIPE_PRICE_AGENCY_MONTHLY", annual: "STRIPE_PRICE_AGENCY_ANNUAL" },
    searches: 250,
    priceMonthly: 32,
    priceAnnual: 29,
    activeLeads: -1,
    proCrm: true,
  },
};

export const PLAN_ORDER: PlanKey[] = ["free", "go", "pro", "agency"];
export const PAID_PLANS: PlanKey[] = ["go", "pro", "agency"];

/** Free trial: card required, charged on day 8 unless cancelled. */
export const TRIAL_DAYS = 7;
/** Caps while trialing, whatever the plan (keeps Google cost and abuse bounded). */
export const TRIAL_LIMITS = { searches: 15 } as const;

/** Terms the pre-Nov-2026 subscribers keep. Only the fields that differ. */
const LEGACY_V1: Partial<Record<PlanKey, Partial<Pick<PlanConfig, "searches" | "activeLeads">>>> = {
  go: { searches: 100, activeLeads: -1 },
  pro: { searches: 250, activeLeads: -1 },
  agency: { searches: 250, activeLeads: -1 },
};

export function isPlanKey(value: unknown): value is PlanKey {
  return typeof value === "string" && value in PLANS;
}

export type PlanLimits = {
  plan: PlanKey;
  searches: number;
  activeLeads: number;
  proCrm: boolean;
  legacy: boolean;
  trialing: boolean;
};

/** Limits for a plan under a pricing version. Unknown plans fall back to free. */
export function getPlanLimits(plan: string | null | undefined, version?: string | null, trialing = false): PlanLimits {
  const key: PlanKey = isPlanKey(plan) ? plan : "free";
  const base = PLANS[key];
  const legacy = version === "v1" ? LEGACY_V1[key] : undefined;
  const searches = legacy?.searches ?? base.searches;
  const onTrial = trialing && key !== "free";
  return {
    plan: key,
    searches: onTrial ? Math.min(searches, TRIAL_LIMITS.searches) : searches,
    activeLeads: legacy?.activeLeads ?? base.activeLeads,
    proCrm: base.proCrm,
    legacy: Boolean(legacy),
    trialing: onTrial,
  };
}

export function isTrialing(user: { plan?: string | null; trialEndsAt?: string | null }): boolean {
  return Boolean(user.trialEndsAt) && user.plan !== "free" && new Date(user.trialEndsAt!).getTime() > Date.now();
}

/** Inside the app only with a paid plan or a running trial (both set `plan`). */
export function hasAppAccess(user: { plan?: string | null }): boolean {
  return isPlanKey(user.plan) && user.plan !== "free";
}

export function limitsForUser(user: { plan?: string | null; pricingVersion?: string | null; trialEndsAt?: string | null }): PlanLimits {
  return getPlanLimits(user.plan, user.pricingVersion, isTrialing(user));
}

/** Agency teams: people per account, owner included. They share the account's searches. */
export const TEAM_SEATS = 3;
export function hasTeams(plan: string | null | undefined): boolean {
  return plan === "agency";
}

/**
 * Searches left after changing plan inside the same billing period. What was already used
 * stays used, so moving between plans never refills the allowance.
 */
export function tokensAfterPlanSwitch(remaining: number, oldLimit: number, newLimit: number): number {
  return Math.max(0, Math.min(newLimit, remaining + newLimit - oldLimit));
}

export function hasProCrm(plan: string | null | undefined): boolean {
  return getPlanLimits(plan).proCrm;
}

/** plan key -> search limit (current terms) */
export const PLAN_LIMITS: Record<string, number> = Object.fromEntries(
  Object.values(PLANS).map((p) => [p.key, p.searches])
);


/** Price shown per month for an interval. */
export function pricePerMonth(planKey: PlanKey, interval: BillingInterval): number {
  return interval === "annual" ? PLANS[planKey].priceAnnual : PLANS[planKey].priceMonthly;
}

/**
 * Stripe Price ID for new subscriptions (reads env at call time).
 * Outside production, a missing monthly price falls back to the legacy env var so
 * local checkout keeps working before the new prices exist.
 */
export function getStripePriceId(planKey: string, interval: BillingInterval = "monthly"): string | null {
  if (!isPlanKey(planKey)) return null;
  const plan = PLANS[planKey];
  if (!plan.priceEnv[interval]) return null;
  const current = process.env[plan.priceEnv[interval]];
  if (current) return current;
  if (interval === "monthly" && process.env.NODE_ENV !== "production" && plan.priceEnvVar) {
    const legacy = process.env[plan.priceEnvVar];
    if (legacy) console.warn(`[plans] ${plan.priceEnv.monthly} missing, using legacy ${plan.priceEnvVar} (dev only)`);
    return legacy ?? null;
  }
  return null;
}

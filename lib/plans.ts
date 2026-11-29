/**
 * Plans: single source of truth for limits, prices and CRM features.
 *
 * Pricing versions
 * - "v2" (current, Nov 2026): Free 3 total · Go 50/10 · Pro 150/50 · Agency 250/150.
 * - "v1" (legacy): subscribers before the change keep their terms. Set per user in
 *   `users.pricing_version` (see docs/sql/2026-11-crm-plans.sql). A legacy user who
 *   changes plan moves to v2.
 *
 * Stripe env var names are legacy-mismatched. Never rename them:
 *   go → STRIPE_GO_PRICE_ID · pro → STRIPE_STARTER_PRICE_ID · agency → STRIPE_PRO_PRICE_ID
 */

export type PlanKey = "free" | "go" | "pro" | "agency";
export type PricingVersion = "v1" | "v2";

export interface PlanConfig {
  key: PlanKey;
  displayName: string;
  /** Env var holding the Stripe Price ID (empty for free) */
  priceEnvVar: string;
  /** Searches per billing cycle. Free: total, never renewed. */
  searches: number;
  demos: number; // -1 = unlimited
  priceMonthly: number;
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
    searches: 3,
    demos: 0,
    priceMonthly: 0,
    activeLeads: 0,
    proCrm: false,
  },
  go: {
    key: "go",
    displayName: "Go",
    priceEnvVar: "STRIPE_GO_PRICE_ID",
    searches: 50,
    demos: 10,
    priceMonthly: 9,
    activeLeads: 50,
    proCrm: false,
  },
  pro: {
    key: "pro",
    displayName: "Pro",
    priceEnvVar: "STRIPE_STARTER_PRICE_ID", // legacy env var name — do not rename
    searches: 150,
    demos: 50,
    priceMonthly: 19,
    activeLeads: -1,
    proCrm: true,
  },
  agency: {
    key: "agency",
    displayName: "Agency",
    priceEnvVar: "STRIPE_PRO_PRICE_ID", // legacy env var name — do not rename
    searches: 250,
    demos: 150,
    priceMonthly: 39,
    activeLeads: -1,
    proCrm: true,
  },
};

export const PLAN_ORDER: PlanKey[] = ["free", "go", "pro", "agency"];

/** Terms the pre-Nov-2026 subscribers keep. Only the fields that differ. */
const LEGACY_V1: Partial<Record<PlanKey, Partial<Pick<PlanConfig, "searches" | "demos" | "activeLeads">>>> = {
  go: { searches: 100, demos: 10, activeLeads: -1 },
  pro: { searches: 250, demos: -1, activeLeads: -1 },
  agency: { searches: 250, demos: -1, activeLeads: -1 },
};

export function isPlanKey(value: unknown): value is PlanKey {
  return typeof value === "string" && value in PLANS;
}

export type PlanLimits = {
  plan: PlanKey;
  searches: number;
  demos: number;
  activeLeads: number;
  proCrm: boolean;
  legacy: boolean;
};

/** Limits for a plan under a pricing version. Unknown plans fall back to free. */
export function getPlanLimits(plan: string | null | undefined, version?: string | null): PlanLimits {
  const key: PlanKey = isPlanKey(plan) ? plan : "free";
  const base = PLANS[key];
  const legacy = version === "v1" ? LEGACY_V1[key] : undefined;
  return {
    plan: key,
    searches: legacy?.searches ?? base.searches,
    demos: legacy?.demos ?? base.demos,
    activeLeads: legacy?.activeLeads ?? base.activeLeads,
    proCrm: base.proCrm,
    legacy: Boolean(legacy),
  };
}

export function limitsForUser(user: { plan?: string | null; pricingVersion?: string | null }): PlanLimits {
  return getPlanLimits(user.plan, user.pricingVersion);
}

export function hasProCrm(plan: string | null | undefined): boolean {
  return getPlanLimits(plan).proCrm;
}

/** plan key -> search limit (current terms) */
export const PLAN_LIMITS: Record<string, number> = Object.fromEntries(
  Object.values(PLANS).map((p) => [p.key, p.searches])
);

/** plan key -> demo limit (-1 = unlimited, current terms) */
export const DEMO_LIMITS: Record<string, number> = Object.fromEntries(
  Object.values(PLANS).map((p) => [p.key, p.demos])
);

/** plan key -> Stripe Price ID (reads env at call time) */
export function getStripePriceId(planKey: string): string | null {
  if (!isPlanKey(planKey)) return null;
  const plan = PLANS[planKey];
  if (!plan.priceEnvVar) return null;
  return process.env[plan.priceEnvVar] ?? null;
}

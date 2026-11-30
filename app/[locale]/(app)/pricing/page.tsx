"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, Loader2 } from "lucide-react";
import { useSidebar } from "../SidebarContext";
import { PLANS, PLAN_ORDER, TRIAL_DAYS, type BillingInterval, type PlanKey } from "@/lib/plans";
import PlanCards from "@/components/pricing/PlanCards";

export default function PricingPage() {
  return <Suspense fallback={null}><Pricing /></Suspense>;
}

function Pricing() {
  const t = useTranslations("appPricing");
  const tc = useTranslations("planCards");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const from = searchParams.get("from");
  const focusPlan = searchParams.get("plan");
  const { plan: currentPlan, limits, trial, billingInterval, hasSubscription, refreshCredits } = useSidebar();
  const [loading, setLoading] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [result, setResult] = useState<{ plan: string; scheduled?: boolean } | null>(null);
  const [error, setError] = useState<false | "generic" | "payment">(false);

  const currentIndex = PLAN_ORDER.indexOf((currentPlan as PlanKey) ?? "free");
  const featured: PlanKey = focusPlan === "agency" ? "agency" : focusPlan === "go" ? "go" : "pro";

  useEffect(() => {
    fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "paywall_viewed", properties: { source: from ? `pricing_page:${from}` : "pricing_page" } }),
    }).catch(() => {});
  }, [from]);

  async function checkout(planKey: PlanKey, interval: BillingInterval) {
    setLoading(planKey);
    setError(false);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey, interval, source: from ?? "pricing_page" }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else { setError("generic"); setLoading(null); }
    } catch {
      setError("generic");
      setLoading(null);
    }
  }

  async function switchPlan(planKey: PlanKey | "free", interval: BillingInterval = billingInterval) {
    setLoading(planKey);
    setError(false);
    try {
      const res = await fetch("/api/stripe/switch-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey, interval }),
      });
      const data = await res.json().catch(() => null);
      if (data?.error === "payment_failed") { setError("payment"); setConfirm(null); return; }
      if (!data?.ok) throw new Error("switch_failed");
      setResult({ plan: planKey, scheduled: data.scheduled });
      setConfirm(null);
      if (!data.scheduled) refreshCredits();
    } catch {
      setError("generic");
    } finally {
      setLoading(null);
    }
  }

  const trialEnd = trial.endsAt
    ? new Date(trial.endsAt).toLocaleDateString(locale === "en" ? "en-US" : "es-ES", { day: "numeric", month: "long" })
    : null;

  return (
    <div className="huntly-portal h-full overflow-y-auto">
      <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-10 sm:px-6 lg:px-10">
        <header className="mx-auto max-w-2xl text-center">
          <h1 className="font-display text-[clamp(32px,4vw,52px)] font-medium leading-[1.05] text-ink">{t("title")}</h1>
          <p className="mt-3 text-[17px] leading-relaxed text-ink-muted">{trial.eligible ? t("subtitleTrial", { days: TRIAL_DAYS }) : t("subtitle")}</p>
        </header>

        {trialEnd && limits?.trialing && (
          <p className="mx-auto mt-6 max-w-2xl rounded-[20px] bg-accent-soft px-5 py-4 text-center text-sm leading-relaxed text-ink">
            {t("trialNote", { plan: PLANS[(currentPlan as PlanKey) ?? "pro"]?.displayName ?? "", date: trialEnd, searches: limits.searches })}
          </p>
        )}
        {limits?.legacy && <p className="mx-auto mt-6 max-w-2xl rounded-[20px] bg-accent-soft px-5 py-4 text-center text-sm leading-relaxed text-ink">{t("legacyNote", { searches: limits.searches })}</p>}
        {error && <p role="alert" className="mx-auto mt-6 max-w-2xl text-center text-sm text-danger">{t(error === "payment" ? "paymentFailed" : "error")}</p>}

        <PlanCards
          className="mt-10"
          featured={featured}
          defaultInterval={billingInterval}
          currentPlan={currentPlan}
          trial={trial.eligible}
          renderAction={({ plan, interval, className }) => {
            const selection = `${plan}:${interval}`;
            const isCurrent = currentPlan === plan && billingInterval === interval;
            const isUp = PLAN_ORDER.indexOf(plan) > currentIndex;
            const intervalOnly = currentPlan === plan;
            const intervalName = t(interval === "annual" ? "intervalAnnual" : "intervalMonthly");
            if (isCurrent) {
              return (
                <p className={`${className} pointer-events-none opacity-70`}>
                  {result?.plan === "free" ? t("cancelScheduled") : result?.plan === plan ? t("updated") : t("currentPlan")}
                </p>
              );
            }
            const onClick = () => {
              if (!hasSubscription) return checkout(plan, interval);
              if (confirm === selection) return switchPlan(plan, interval);
              setConfirm(selection);
            };
            return (
              <button type="button" onClick={onClick} disabled={!!loading} data-ml-goal="checkout_click" data-ml-goal-plan={plan} className={`${className} disabled:opacity-60`}>
                {loading === plan ? <Loader2 className="h-4 w-4 animate-spin" /> : confirm === selection
                  ? (limits?.trialing ? t("confirmTrial") : interval !== billingInterval ? t("confirmInterval") : isUp ? t("confirmUpgrade") : t("confirmDowngrade", { plan: PLANS[plan].displayName }))
                  : (
                    <>
                      {!hasSubscription
                        ? (trial.eligible ? tc("ctaTrial", { days: TRIAL_DAYS }) : t("choose", { plan: PLANS[plan].displayName }))
                        : intervalOnly ? t("switchInterval", { interval: intervalName }) : isUp ? t("upgrade", { plan: PLANS[plan].displayName }) : t("downgrade", { plan: PLANS[plan].displayName })}
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/card:translate-x-0.5" strokeWidth={1.75} />
                    </>
                  )}
              </button>
            );
          }}
        />

        {confirm && confirm !== "free" && (() => {
          const [plan, interval] = confirm.split(":") as [PlanKey, BillingInterval];
          const note = limits?.trialing ? "noteTrial" : interval !== billingInterval ? "noteInterval" : PLAN_ORDER.indexOf(plan) > currentIndex ? "noteUpgrade" : "noteDowngrade";
          return <p role="status" className="mx-auto mt-8 max-w-2xl rounded-[20px] bg-surface px-5 py-4 text-center text-sm leading-relaxed text-ink-muted">
            {t(note)}{limits?.legacy ? ` ${t("noteLegacy")}` : ""}
          </p>;
        })()}

        <p className="mt-8 text-center text-sm text-ink-faint">{trial.eligible ? tc("trialNote", { days: TRIAL_DAYS }) : t("priceNote")}</p>
        {hasSubscription && (
          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={() => (confirm === "free" ? switchPlan("free") : setConfirm("free"))}
              disabled={!!loading}
              className="text-sm text-ink-faint underline-offset-4 transition-colors duration-150 hover:text-danger hover:underline disabled:opacity-50"
            >
              {loading === "free" ? t("cancel") : confirm === "free" ? t("confirmCancel") : result?.plan === "free" ? t("cancelScheduled") : t("cancel")}
            </button>
          </div>
        )}

        <section className="mx-auto mt-16 max-w-2xl rounded-[28px] bg-surface p-7 text-center shadow-panel ring-1 ring-line/55">
          <h2 className="font-display text-xl font-medium text-ink">{t("valueTitle")}</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{t("valueBody")}</p>
        </section>

        <p className="mt-10 text-center text-sm text-ink-muted">
          {t("contactUs")}{" "}
          <a href="mailto:huntly@outlook.es" className="text-accent-ink transition-colors duration-150 hover:text-ink">huntly@outlook.es</a>
        </p>
      </main>
    </div>
  );
}

"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ArrowRight, Check, Loader2, Minus } from "lucide-react";
import { useSidebar } from "../SidebarContext";
import { PLANS, PLAN_ORDER, type PlanKey } from "@/lib/plans";

type Pending = { plan: PlanKey; kind: "switch" | "cancel" } | null;

export default function PricingPage() {
  return <Suspense fallback={null}><Pricing /></Suspense>;
}

function Pricing() {
  const t = useTranslations("appPricing");
  const searchParams = useSearchParams();
  const from = searchParams.get("from");
  const focusPlan = searchParams.get("plan");
  const { plan: currentPlan, limits } = useSidebar();
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Pending>(null);
  const [result, setResult] = useState<{ plan: string; scheduled?: boolean } | null>(null);
  const [error, setError] = useState(false);

  const hasPaidPlan = currentPlan !== "free";
  const currentIndex = PLAN_ORDER.indexOf((currentPlan as PlanKey) ?? "free");
  const highlighted: PlanKey = focusPlan === "agency" ? "agency" : "pro";

  useEffect(() => {
    fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "paywall_viewed", properties: { source: from ? `pricing_page:${from}` : "pricing_page" } }),
    }).catch(() => {});
  }, [from]);

  async function checkout(planKey: PlanKey) {
    setLoadingPlan(planKey);
    setError(false);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey, source: from ?? "pricing_page" }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else { setError(true); setLoadingPlan(null); }
    } catch {
      setError(true);
      setLoadingPlan(null);
    }
  }

  async function switchPlan(planKey: PlanKey | "free") {
    setLoadingPlan(planKey);
    setError(false);
    try {
      const res = await fetch("/api/stripe/switch-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey }),
      });
      const data = await res.json();
      if (!data.ok) throw new Error("switch_failed");
      setResult({ plan: planKey, scheduled: data.scheduled });
      setConfirm(null);
      if (!data.scheduled) setTimeout(() => window.location.reload(), 1500);
    } catch {
      setError(true);
    } finally {
      setLoadingPlan(null);
    }
  }

  const onPick = (key: PlanKey) => {
    if (!hasPaidPlan) return checkout(key);
    if (confirm?.plan === key && confirm.kind === "switch") return switchPlan(key);
    setConfirm({ plan: key, kind: "switch" });
  };

  return (
    <div className="huntly-portal h-full overflow-y-auto">
      <main className="mx-auto w-full max-w-[1320px] px-4 pb-24 pt-10 sm:px-6 lg:px-10">
        <header className="max-w-2xl">
          <h1 className="font-display text-[clamp(32px,4vw,52px)] font-medium leading-[1.05] text-ink">{t("title")}</h1>
          <p className="mt-3 text-[17px] leading-relaxed text-ink-muted">{t("subtitle")}</p>
        </header>

        {limits?.legacy && <p className="mt-6 max-w-2xl rounded-[20px] bg-accent-soft px-5 py-4 text-sm leading-relaxed text-ink">{t("legacyNote", { searches: limits.searches })}</p>}
        {error && <p role="alert" className="mt-6 text-sm text-danger">{t("error")}</p>}

        <div className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {PLAN_ORDER.map((key, index) => {
            const plan = PLANS[key];
            const isCurrent = currentPlan === key;
            const isHighlight = key === highlighted;
            const features = t.raw(`plans.${key}.features`) as string[];
            const missing = key === "free" ? (t.raw("plans.free.missing") as string[]) : [];
            const isLoading = loadingPlan === key;
            const confirming = confirm?.plan === key;
            const isUp = index > currentIndex;

            const primary = "bg-accent text-on-accent hover:bg-accent-hover";
            const quiet = "bg-surface-raised text-ink hover:bg-line";
            const onField = "bg-field-ink text-field hover:bg-white/90";

            return (
              <article
                key={key}
                className={`relative flex flex-col rounded-[28px] p-7 shadow-soft transition-transform duration-200 hover:-translate-y-0.5 ${isHighlight ? "huntly-grain bg-field text-field-ink" : "bg-surface text-ink"} ${key === "free" && hasPaidPlan ? "hidden sm:flex" : ""}`}
              >
                <div className="relative flex items-center justify-between gap-3">
                  <h2 className="text-lg font-medium">{plan.displayName}</h2>
                  {isCurrent ? (
                    <span className={`text-sm ${isHighlight ? "text-field-muted" : "text-ink-faint"}`}>{t("currentPlan")}</span>
                  ) : isHighlight ? (
                    <span className="text-sm text-field-accent">{t("recommended")}</span>
                  ) : null}
                </div>
                <p className="relative mt-5 flex items-baseline gap-1">
                  <span className="font-display text-[48px] font-medium leading-none tabular-nums">${plan.priceMonthly}</span>
                  <span className={`text-sm ${isHighlight ? "text-field-muted" : "text-ink-muted"}`}>{t("period")}</span>
                </p>
                <p className={`relative mt-3 min-h-[2.75rem] text-[15px] leading-snug ${isHighlight ? "text-field-muted" : "text-ink-muted"}`}>{t(`plans.${key}.desc`)}</p>

                <ul className="relative mt-6 flex-1 space-y-2.5">
                  {features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5 text-[15px] leading-snug">
                      <Check className={`mt-0.5 h-4 w-4 shrink-0 ${isHighlight ? "text-field-accent" : "text-accent"}`} strokeWidth={2} aria-hidden />
                      {feature}
                    </li>
                  ))}
                  {missing.map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5 text-[15px] leading-snug text-ink-faint">
                      <Minus className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                      {feature}
                    </li>
                  ))}
                </ul>

                <div className="relative mt-8">
                  {isCurrent ? (
                    <p className={`flex h-12 items-center justify-center rounded-full text-sm ${isHighlight ? "bg-white/10 text-field-muted" : "bg-canvas text-ink-muted"}`}>
                      {result?.plan === "free" ? t("cancelScheduled") : result?.plan === key ? t("updated") : t("currentPlan")}
                    </p>
                  ) : key === "free" ? (
                    hasPaidPlan ? (
                      <button
                        type="button"
                        onClick={() => (confirm?.kind === "cancel" ? switchPlan("free") : setConfirm({ plan: "free", kind: "cancel" }))}
                        disabled={!!loadingPlan}
                        className="flex h-12 w-full items-center justify-center rounded-full text-sm text-ink-muted transition-colors duration-150 hover:bg-canvas hover:text-danger disabled:opacity-50"
                      >
                        {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : confirm?.kind === "cancel" ? t("confirmCancel") : t("cancel")}
                      </button>
                    ) : (
                      <Link href="/search" className={`flex h-12 items-center justify-center rounded-full text-sm transition-colors duration-150 ${quiet}`}>{t("startFree")}</Link>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPick(key)}
                      data-ml-goal="checkout_click"
                      data-ml-goal-plan={key}
                      disabled={!!loadingPlan}
                      className={`group flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-4 py-3 text-center text-[15px] font-medium transition-colors duration-150 disabled:opacity-60 ${isHighlight ? onField : key === "go" && !hasPaidPlan ? primary : quiet}`}
                    >
                      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : confirming ? (
                        isUp ? t("confirmUpgrade") : t("confirmDowngrade", { plan: plan.displayName })
                      ) : (
                        <>
                          {!hasPaidPlan ? t("choose", { plan: plan.displayName }) : isUp ? t("upgrade", { plan: plan.displayName }) : t("downgrade", { plan: plan.displayName })}
                          <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.75} />
                        </>
                      )}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <p className="mt-5 text-sm text-ink-faint">{t("priceNote")}</p>

        <section className="mt-14 max-w-2xl rounded-[28px] bg-surface p-7 shadow-soft">
          <h2 className="font-display text-xl font-medium text-ink">{t("valueTitle")}</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{t("valueBody")}</p>
        </section>

        <p className="mt-10 text-sm text-ink-muted">
          {t("contactUs")}{" "}
          <a href="mailto:huntly@outlook.es" className="text-accent-ink transition-colors duration-150 hover:text-ink">huntly@outlook.es</a>
        </p>
      </main>
    </div>
  );
}

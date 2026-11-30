"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CreditCard, Loader2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSidebar } from "@/app/[locale]/(app)/SidebarContext";
import { PAID_PLANS, PLANS, type BillingInterval, type PlanKey } from "@/lib/plans";
import type { BillingSummary } from "@/lib/billing-summary";
import { quotePrimary, quoteSecondary } from "@/components/quotes/quote-ui";

export function PlanSettings() {
  const t = useTranslations("settingsPlan");
  const locale = useLocale();
  const { plan, limits, credits, bonusTokens, trial, billingInterval, hasSubscription, teamRole, teamOwnerName } = useSidebar();
  const member = teamRole === "member";
  const [interval, setInterval] = useState<BillingInterval>(billingInterval);
  const [billing, setBilling] = useState<BillingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const current = PLANS[plan as PlanKey];
  const money = (amount: number, currency = "USD") => new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
  const date = (value: string) => new Intl.DateTimeFormat(locale, { dateStyle: "long" }).format(new Date(value));

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    if (member) { setLoading(false); return () => controller.abort(); }
    fetch("/api/billing", { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error("billing_unavailable");
      return response.json();
    }).then(setBilling).catch(() => {}).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry, member]);

  async function portal() {
    setOpening(true);
    setError(false);
    try {
      const response = await fetch("/api/stripe/portal", { method: "POST" });
      const data = await response.json();
      if (!response.ok || !data.url) throw new Error("portal_failed");
      window.location.assign(data.url);
    } catch {
      setError(true);
      setOpening(false);
    }
  }

  return (
    <section id="plan" className="scroll-mt-5 rounded-[28px] bg-surface p-5 sm:p-7" aria-labelledby="settings-plan-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="settings-plan-title" className="flex flex-wrap items-center gap-2 font-display text-2xl font-medium text-ink">{t("title", { plan: current?.displayName ?? plan })}{limits?.legacy && !limits.trialing && <span className="rounded-full bg-accent-soft px-2.5 py-0.5 font-sans text-xs font-medium text-accent-ink">{t("founder")}</span>}</h2>
          <p className="mt-1 text-sm text-ink-muted">{t(limits?.trialing ? "trial" : limits?.legacy ? "legacy" : "current")}</p>
        </div>
        {billing?.amount != null && billing.currency ? <p className="font-display text-2xl font-medium tabular-nums text-ink">
          {money(billing.amount / 100, billing.currency.toUpperCase())}<span className="ml-1 text-sm font-normal text-ink-muted">{t(billing.interval === "annual" ? "perYear" : "perMonth")}</span>
        </p> : loading && hasSubscription ? <Loader2 size={18} className="animate-spin text-ink-muted" aria-label={t("loading")} /> : null}
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <dl className="space-y-2 text-sm">
          <div className="flex flex-wrap justify-between gap-2"><dt className="text-ink-muted">{t("searches")}</dt><dd className="tabular-nums text-ink">{t("balance", { remaining: credits ?? "–", limit: limits?.searches ?? 0 })}</dd></div>
          {bonusTokens > 0 && <div className="flex justify-between gap-2"><dt className="text-ink-muted">{t("bonus")}</dt><dd className="tabular-nums text-ink">{bonusTokens}</dd></div>}
          <div className="flex flex-wrap justify-between gap-2"><dt className="text-ink-muted">{t("leads")}</dt><dd className="text-ink">{limits?.activeLeads === -1 ? t("unlimited") : t("leadLimit", { count: limits?.activeLeads ?? 0 })}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-ink-muted">{t("quotes")}</dt><dd className="text-ink">{t("included")}</dd></div>
          <div className="flex justify-between gap-2"><dt className="text-ink-muted">{t("crm")}</dt><dd className="text-ink">{t(limits?.proCrm ? "crmPro" : "crmBasic")}</dd></div>
        </dl>
        <div className="space-y-3 text-sm text-ink-muted">
          {trial.endsAt && <p>{t("trialEnds", { date: date(trial.endsAt) })}</p>}
          {billing?.renewsAt && !trial.endsAt && <p>{t(billing.cancelAtPeriodEnd ? "ends" : "renews", { date: date(billing.renewsAt) })}</p>}
          {limits?.legacy && <p>{t("legacyHint")}</p>}
          {!loading && !billing && hasSubscription && <div><p>{t("billingError")}</p><button type="button" className="mt-1 min-h-10 text-accent-ink hover:text-ink" onClick={() => setRetry((n) => n + 1)}>{t("retry")}</button></div>}
          {member ? <p>{t("teamMember", { name: teamOwnerName ?? "" })}</p> : !hasSubscription && <p>{t("assigned")}</p>}
          <div className="flex flex-wrap gap-2">
            {!member && <Link href={`/${locale}/pricing`} className={quotePrimary}>{t("compare")}<ArrowUpRight size={16} aria-hidden /></Link>}
            {hasSubscription && <button type="button" onClick={portal} disabled={opening} className={quoteSecondary}><CreditCard size={16} aria-hidden />{t(opening ? "opening" : "billing")}</button>}
          </div>
          {error && <p role="alert" className="text-danger">{t("portalError")}</p>}
        </div>
      </div>

      <div className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-medium text-ink">{t("prices")}</h3>
          <fieldset className="flex rounded-full bg-canvas p-1">
            <legend className="sr-only">{t("interval")}</legend>
            {(["monthly", "annual"] as const).map((value) => <label key={value} className="relative cursor-pointer">
              <input type="radio" className="peer sr-only" name="settings-billing" checked={interval === value} onChange={() => setInterval(value)} />
              <span className="inline-flex min-h-10 items-center rounded-full px-3 text-sm text-ink-muted peer-checked:bg-surface-raised peer-checked:text-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">{t(value)}</span>
            </label>)}
          </fieldset>
        </div>
        <dl className="mt-3 space-y-1">
          {PAID_PLANS.map((key) => <div key={key} className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1 py-3">
            <dt className="text-base text-ink">{PLANS[key].displayName}<span className="ml-3 text-sm text-ink-muted">{t("searchCount", { count: PLANS[key].searches })}</span></dt>
            <dd className="text-right"><span className="text-lg tabular-nums text-ink">{money(interval === "annual" ? PLANS[key].priceAnnual : PLANS[key].priceMonthly)}</span><span className="ml-1 text-sm text-ink-muted">{t("perMonth")}</span>{interval === "annual" && <span className="ml-2 text-xs text-ink-muted">{t("annualCharge", { amount: money(PLANS[key].priceAnnual * 12) })}</span>}</dd>
          </div>)}
        </dl>
        <p className="mt-2 text-xs leading-relaxed text-ink-muted">{t("priceHint")}</p>
      </div>
    </section>
  );
}

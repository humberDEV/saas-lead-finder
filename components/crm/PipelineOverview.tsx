"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, PhoneCall } from "lucide-react";
import { UpgradePrompt } from "./UpgradePrompt";
import {
  daysFromToday, formatMoney, isDueToday, isOpenStatus, normalizeStatus, sumByCurrency, trackClient, type Lead,
} from "./crm-constants";

type Summary = { locked: boolean; touches?: number; won?: number; previousTouches?: number | null; previousWon?: number | null } | null;

const WEEK_MS = 7 * 86_400_000;

function Money({ totals, locale, empty }: { totals: Record<string, number>; locale: string; empty: string }) {
  const entries = Object.entries(totals);
  if (entries.length === 0) return <>{empty}</>;
  return <>{entries.map(([currency, value]) => formatMoney(value, currency, locale)).join(" · ")}</>;
}

/** Change against the previous 7 days, under a weekly number. */
function Trend({ current, previous }: { current: number | null | undefined; previous: number | null | undefined }) {
  const t = useTranslations("crmPro.week");
  if (current == null || previous == null) return null;
  const diff = current - previous;
  if (diff === 0) return null;
  const tone = diff > 0 ? "text-success" : "text-ink-faint";
  return (
    <p className={`mt-2 whitespace-nowrap text-xs tabular-nums ${tone}`} title={t("trendTitle")}>
      {t(diff > 0 ? "trendUp" : "trendDown", { count: Math.abs(diff) })}
    </p>
  );
}

/** Segmented meter for the Go open-lead cap: discrete steps, never a gradient. */
function CapMeter({ open, limit }: { open: number; limit: number }) {
  const t = useTranslations("crmPro.cap");
  const segments = 25;
  const ratio = Math.min(1, open / limit);
  const lit = Math.round(ratio * segments);
  const tone = ratio >= 1 ? "bg-danger" : ratio >= 0.8 ? "bg-warning" : "bg-accent";
  const left = Math.max(0, limit - open);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-ink-muted">{t("label")}</span>
        <span className="tabular-nums text-ink">{t("count", { open, limit })}</span>
      </div>
      <div className="mt-2.5 flex gap-[3px]" role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={open} aria-label={t("label")}>
        {Array.from({ length: segments }, (_, i) => (
          <span key={i} className={`h-2 flex-1 rounded-full transition-colors duration-200 ${i < lit ? tone : "bg-line"}`} style={{ transitionDelay: `${i * 8}ms` }} />
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-faint">{left === 0 ? t("full") : t("left", { count: left })}</p>
    </div>
  );
}

export function PipelineOverview({
  leads, proCrm, activeLimit, currency, onOpenLead, onStartSession,
}: {
  leads: Lead[];
  proCrm: boolean;
  /** Go cap on open leads, -1 when there is none. */
  activeLimit: number;
  currency: string;
  onOpenLead: (id: string) => void;
  onStartSession: (mode: "due" | "new") => void;
}) {
  const t = useTranslations("crmPro");
  const locale = useLocale();
  const [summary, setSummary] = useState<Summary>(null);
  const [prompt, setPrompt] = useState<"weekly" | "today" | null>(null);

  useEffect(() => {
    trackClient("weekly_summary_viewed", { pro: proCrm });
    if (!proCrm) return;
    fetch("/api/crm/summary").then((r) => (r.ok ? r.json() : null)).then(setSummary).catch(() => setSummary(null));
  }, [proCrm]);

  const stats = useMemo(() => {
    const now = Date.now();
    const open = leads.filter((lead) => isOpenStatus(normalizeStatus(lead.status)));
    const won = leads.filter((lead) => normalizeStatus(lead.status) === "CERRADO");
    return {
      open,
      openCount: open.length,
      newThisWeek: leads.filter((lead) => now - new Date(lead.createdAt).getTime() < WEEK_MS).length,
      newLastWeek: leads.filter((lead) => { const age = now - new Date(lead.createdAt).getTime(); return age >= WEEK_MS && age < 2 * WEEK_MS; }).length,
      toContact: leads.filter((lead) => normalizeStatus(lead.status) === "PENDIENTE").length,
      wonCount: won.length,
      pipeline: sumByCurrency(open, currency),
      wonValue: sumByCurrency(won, currency),
      due: leads
        .filter(isDueToday)
        .sort((a, b) => new Date(a.nextFollowUpAt!).getTime() - new Date(b.nextFollowUpAt!).getTime()),
    };
  }, [leads, currency]);

  const dueLabel = (iso: string) => {
    const days = daysFromToday(iso);
    if (days === 0) return t("today.dueToday");
    return t("today.overdue", { count: -days });
  };

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]" aria-label={t("week.title")}>
      {/* Week at a glance */}
      <div className="rounded-[28px] bg-surface p-6 shadow-panel ring-1 ring-line/55 sm:p-7">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-medium text-ink">{t("week.title")}</h2>
          <p className="text-xs text-ink-faint">{t("week.range")}</p>
        </div>
        <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-4">
          <div>
            <dt className="text-sm text-ink-muted">{t("week.new")}</dt>
            <dd className="mt-2 font-display text-[clamp(36px,4vw,48px)] font-medium leading-none tracking-[-0.03em] tabular-nums text-ink">{stats.newThisWeek}</dd>
            <Trend current={stats.newThisWeek} previous={stats.newLastWeek} />
          </div>
          <div>
            <dt className="text-sm text-ink-muted">{proCrm ? t("week.touches") : t("week.toContact")}</dt>
            <dd className="mt-2 font-display text-[clamp(36px,4vw,48px)] font-medium leading-none tracking-[-0.03em] tabular-nums text-ink">
              {proCrm ? summary?.touches ?? "–" : stats.toContact}
            </dd>
            {proCrm && <Trend current={summary?.touches} previous={summary?.previousTouches} />}
          </div>
          <div>
            <dt className="text-sm text-ink-muted">{t("week.won")}</dt>
            <dd className="mt-2 font-display text-[clamp(36px,4vw,48px)] font-medium leading-none tracking-[-0.03em] tabular-nums text-ink">{proCrm ? summary?.won ?? "–" : stats.wonCount}</dd>
            {proCrm && <Trend current={summary?.won} previous={summary?.previousWon} />}
            {proCrm && <p className="mt-1.5 truncate text-xs text-ink-faint"><Money totals={stats.wonValue} locale={locale} empty={t("week.noValue")} /></p>}
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-ink-muted">{t("week.pipeline")}</dt>
            {proCrm ? (
              <dd className="mt-1 truncate font-display text-[26px] font-medium leading-[34px] tabular-nums text-ink">
                <Money totals={stats.pipeline} locale={locale} empty="–" />
              </dd>
            ) : (
              <dd className="mt-1">
                <button type="button" onClick={() => { setPrompt("weekly"); trackClient("pro_feature_attempted", { feature: "pipeline_total" }); }} className="text-left text-sm leading-snug text-accent-ink transition-colors duration-150 hover:text-ink">
                  {t("week.pipelineLocked")}
                </button>
              </dd>
            )}
          </div>
        </dl>
        {activeLimit >= 0 && <div className="mt-7"><CapMeter open={stats.openCount} limit={activeLimit} /></div>}
        {prompt === "weekly" && <UpgradePrompt trigger="weekly" onDismiss={() => setPrompt(null)} className="mt-6" />}
      </div>

      {/* Today */}
      <div className="huntly-grain relative overflow-hidden rounded-[28px] bg-field p-6 text-field-ink shadow-soft sm:p-7">
        <div className="relative">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-medium">{t("today.title")}</h2>
            {proCrm && stats.due.length > 0 && <span className="text-sm tabular-nums text-field-muted">{t("today.count", { count: stats.due.length })}</span>}
          </div>

          {proCrm && stats.due.length > 0 ? (
            <ul className="mt-4 space-y-1">
              {stats.due.slice(0, 4).map((lead) => (
                <li key={lead.id}>
                  <button type="button" onClick={() => onOpenLead(lead.id)} className="flex w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors duration-150 hover:bg-white/[0.07]">
                    <span className="min-w-0 truncate text-[15px]">{lead.name}</span>
                    <span className={`shrink-0 text-xs tabular-nums ${daysFromToday(lead.nextFollowUpAt!) < 0 ? "text-field-accent" : "text-field-muted"}`}>{dueLabel(lead.nextFollowUpAt!)}</span>
                  </button>
                </li>
              ))}
              {stats.due.length > 4 && <li className="px-3 pt-1 text-xs text-field-muted">{t("today.more", { count: stats.due.length - 4 })}</li>}
            </ul>
          ) : (
            <p className="mt-3 text-[15px] leading-relaxed text-field-muted">
              {proCrm
                ? stats.toContact > 0 ? t("today.emptyWithNew", { count: stats.toContact }) : t("today.empty")
                : stats.toContact > 0 ? t("today.goWithNew", { count: stats.toContact }) : t("today.goEmpty")}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {(stats.due.length > 0 && proCrm) || stats.toContact > 0 ? (
              <button
                type="button"
                onClick={() => onStartSession(proCrm && stats.due.length > 0 ? "due" : "new")}
                className="group inline-flex h-11 items-center gap-2 rounded-full bg-field-ink px-5 text-[15px] font-medium text-field transition-colors duration-150 hover:bg-white/90"
              >
                <PhoneCall className="h-4 w-4" strokeWidth={1.75} />
                {t("today.start")}
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.75} />
              </button>
            ) : null}
            {!proCrm && (
              <button type="button" onClick={() => { setPrompt(prompt === "today" ? null : "today"); trackClient("pro_feature_attempted", { feature: "today" }); }} className="text-sm text-field-muted underline-offset-4 transition-colors duration-150 hover:text-field-ink hover:underline">
                {t("today.goReminders")}
              </button>
            )}
          </div>
          {prompt === "today" && <UpgradePrompt trigger="today" tone="field" onDismiss={() => setPrompt(null)} className="mt-5" />}
        </div>
      </div>
    </section>
  );
}

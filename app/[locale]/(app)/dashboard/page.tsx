"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link, useRouter } from "@/i18n/navigation";
import { EmptyState } from "@/components/app/EmptyState";
import { useLocale, useTranslations } from "next-intl";
import { useUser } from "@clerk/nextjs";
import { ArrowRight, MessageCircle, Phone, Search, X } from "lucide-react";
import { useSidebar } from "../SidebarContext";
import { useLeads } from "@/hooks/useLeads";
import { useSearchHistory } from "@/hooks/useSearchHistory";
import { useMessages } from "@/hooks/useMessages";
import ScoreNote from "@/components/ScoreNote";
import StreakCard from "@/components/today/StreakCard";
import { QuoteAcceptanceNotices } from "@/components/quotes/QuoteAcceptanceNotices";
import { PipelineOverview } from "@/components/crm/PipelineOverview";
import { CallSession } from "@/components/crm/CallSession";
import { LeadDrawer } from "@/components/crm/LeadDrawer";
import { TemplatesDialog } from "@/components/crm/TemplatesDialog";
import { UpgradePrompt } from "@/components/crm/UpgradePrompt";
import { cityFromAddress, isDueToday, isOpenStatus, normalizeStatus, touchLead, type Lead } from "@/components/crm/crm-constants";


export default function TodayPage() {
  return <Suspense fallback={null}><Today /></Suspense>;
}

function greetingKey(hour: number) {
  if (hour < 6) return "night";
  if (hour < 13) return "morning";
  if (hour < 20) return "afternoon";
  return "evening";
}

function Today() {
  const t = useTranslations("today");
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const { user } = useUser();
  const { limits, currency, plan } = useSidebar();
  const { leads, loading, error, templates, setTemplates, patchLead, markActivity, deleteLead, proCrm } = useLeads();
  const { whatsappFor } = useMessages();
  const [session, setSession] = useState<Lead[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const { history } = useSearchHistory();
  const recent = history.slice(0, 6);
  const [niche, setNiche] = useState("");
  const [city, setCity] = useState("");
  const [welcome, setWelcome] = useState(params.get("welcome") === "1");
  const autoCall = useRef(params.get("call") === "1");



  const now = new Date();
  const name = user?.firstName ?? "";
  const dateLabel = now.toLocaleDateString(locale === "en" ? "en-US" : "es-ES", { weekday: "long", day: "numeric", month: "long" });

  const queues = useMemo(() => {
    const open = leads.filter((lead) => isOpenStatus(normalizeStatus(lead.status)) && lead.phone);
    const due = open.filter(isDueToday).sort((a, b) => new Date(a.nextFollowUpAt!).getTime() - new Date(b.nextFollowUpAt!).getTime());
    const fresh = open.filter((lead) => normalizeStatus(lead.status) === "PENDIENTE" && !isDueToday(lead)).sort((a, b) => b.score - a.score);
    return { due, fresh };
  }, [leads]);

  const startSession = (mode: "due" | "new" | "all") => {
    const queue = (mode === "due" ? queues.due : mode === "new" ? queues.fresh : [...queues.due, ...queues.fresh]).slice(0, 40);
    if (queue.length) {
      setOpenId(null);
      setSession(queue);
    }
  };

  // From the morning email: "Abrir mi lista" lands here with ?call=1.
  useEffect(() => {
    if (!autoCall.current || loading) return;
    autoCall.current = false;
    if (queues.due.length || queues.fresh.length) startSession("all");
    router.replace("/dashboard");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const openLead = leads.find((lead) => lead.id === openId) ?? null;

  const goSearch = (event: React.FormEvent) => {
    event.preventDefault();
    if (!niche.trim() || !city.trim()) return;
    router.push(`/search?niche=${encodeURIComponent(niche.trim())}&city=${encodeURIComponent(city.trim())}`);
  };

  const quickSearch = (
    <form onSubmit={goSearch} className="flex flex-col gap-2 sm:flex-row">
      <label className="sr-only" htmlFor="today-niche">{t("search.niche")}</label>
      <input id="today-niche" value={niche} onChange={(event) => setNiche(event.target.value)} placeholder={t("search.nichePlaceholder")} className="h-12 min-w-0 flex-1 rounded-full bg-canvas px-5 text-[15px] text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent" />
      <label className="sr-only" htmlFor="today-city">{t("search.city")}</label>
      <input id="today-city" value={city} onChange={(event) => setCity(event.target.value)} placeholder={t("search.cityPlaceholder")} className="h-12 min-w-0 flex-1 rounded-full bg-canvas px-5 text-[15px] text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent" />
      <button type="submit" disabled={!niche.trim() || !city.trim()} className="group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-accent px-6 text-[15px] font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover disabled:opacity-50">
        <Search className="h-4 w-4" strokeWidth={1.75} />{t("search.cta")}
      </button>
    </form>
  );

  return (
    <div className="h-full overflow-y-auto">
      <main className="mx-auto w-full max-w-[1200px] px-4 pb-24 pt-8 sm:px-6 lg:px-10 lg:pt-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <p className="text-sm capitalize text-ink-faint">{dateLabel}</p>
            <h1 className="mt-1 font-display text-[clamp(30px,3.4vw,42px)] font-medium leading-[1.08] tracking-[-0.025em] text-ink">
              {t(`greeting.${greetingKey(now.getHours())}`, { name })}
            </h1>
          </div>
          {(queues.due.length > 0 || queues.fresh.length > 0) && (
            <button type="button" onClick={() => startSession("all")} className="group inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 text-[15px] font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">
              <Phone className="h-4 w-4" strokeWidth={1.75} />
              {t("callAll", { count: Math.min(40, queues.due.length + queues.fresh.length) })}
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.75} />
            </button>
          )}
        </header>

        <QuoteAcceptanceNotices />

        {welcome && (
          <section className="huntly-grain relative mb-6 overflow-hidden rounded-[28px] bg-field p-6 text-field-ink shadow-soft sm:p-8">
            <button type="button" onClick={() => setWelcome(false)} aria-label={t("welcome.dismiss")} className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-field-muted transition-colors duration-150 hover:bg-white/10 hover:text-field-ink">
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <div className="relative max-w-2xl">
              <h2 className="font-display text-2xl font-medium">{t("welcome.title")}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-field-muted">{t("welcome.body")}</p>
            </div>
          </section>
        )}

        {loading ? (
          <div className="grid gap-4 lg:grid-cols-[1fr_340px]" aria-busy="true">
            <div className="h-[280px] animate-pulse rounded-[28px] bg-surface" />
            <div className="h-[280px] animate-pulse rounded-[28px] bg-surface" />
          </div>
        ) : error ? (
          <p className="rounded-[28px] bg-surface p-8 text-center text-[15px] text-ink-muted">{t("loadError")}</p>
        ) : leads.length === 0 ? (
          <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
            <section className="rounded-[28px] bg-surface p-7 shadow-panel ring-1 ring-line/55 sm:p-9">
              <h2 className="font-display text-[28px] font-medium leading-tight text-ink">{t("empty.title")}</h2>
              <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-muted">{t("empty.body")}</p>
              <div className="mt-6">{quickSearch}</div>
            </section>
            <StreakCard />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
              <PipelineOverview
                leads={leads}
                proCrm={proCrm}
                activeLimit={limits?.activeLeads ?? -1}
                currency={currency}
                onOpenLead={setOpenId}
                onStartSession={(mode) => startSession(mode)}
              />
              <StreakCard />
            </div>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
              <section className="rounded-[28px] bg-surface p-6 shadow-panel ring-1 ring-line/55 sm:p-7" aria-labelledby="fresh-title">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="fresh-title" className="text-lg font-medium text-ink">{t("fresh.title")}</h2>
                  <Link href="/crm" className="text-sm text-accent-ink transition-colors duration-150 hover:text-ink">{t("fresh.all")}</Link>
                </div>
                {queues.fresh.length === 0 ? (
                  <EmptyState bare title={t("fresh.empty")} action={
                    <Link href="/search" className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">
                      <Search className="h-4 w-4" strokeWidth={1.75} />{t("fresh.cta")}
                    </Link>
                  } />
                ) : (
                  <ul className="mt-4 space-y-1">
                    {queues.fresh.slice(0, 6).map((lead) => {
                      const phone = lead.phone?.replace(/[^0-9+]/g, "") ?? "";
                      return (
                        <li key={lead.id} className="group flex items-center gap-3 rounded-[18px] px-3 py-2.5 transition-colors duration-150 hover:bg-surface-raised">
                          <button type="button" onClick={() => setOpenId(lead.id)} className="min-w-0 flex-1 text-left">
                            <span className="flex items-center gap-2">
                              <span className="truncate text-[15px] text-ink">{lead.name}</span>
                              <ScoreNote score={lead.score} className="hidden sm:inline-flex" />
                            </span>
                            <span className="mt-0.5 block truncate text-[13px] text-ink-muted">{cityFromAddress(lead.address)}{lead.scoreLabel ? ` · ${lead.scoreLabel}` : ""}</span>
                          </button>
                          {lead.hasWhatsapp && (
                            <a href={`https://wa.me/${phone}?text=${encodeURIComponent(whatsappFor(lead))}`} target="_blank" rel="noopener noreferrer" onClick={() => touchLead(lead.id, "whatsapp")} aria-label={`${t("whatsapp")} ${lead.name}`} className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-line hover:text-ink">
                              <MessageCircle className="h-4 w-4" strokeWidth={1.75} />
                            </a>
                          )}
                          <a href={`tel:${phone}`} onClick={() => touchLead(lead.id, "call")} aria-label={`${t("call")} ${lead.name}`} className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-surface-raised text-ink transition-colors duration-150 hover:bg-accent hover:text-on-accent">
                            <Phone className="h-4 w-4" strokeWidth={1.75} />
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <section className="rounded-[28px] bg-surface p-6 shadow-panel ring-1 ring-line/55" aria-labelledby="recent-title">
                <h2 id="recent-title" className="text-lg font-medium text-ink">{t("recent.title")}</h2>
                {recent.length === 0 ? (
                  <p className="mt-3 text-sm text-ink-muted">{t("recent.empty")}</p>
                ) : (
                  <ul className="mt-3 space-y-1">
                    {recent.map((row) => (
                      <li key={row.id}>
                        <Link href={`/search?niche=${encodeURIComponent(row.niche)}&city=${encodeURIComponent(row.city)}`} className="flex items-center justify-between gap-3 rounded-[16px] px-3 py-2 transition-colors duration-150 hover:bg-surface-raised">
                          <span className="min-w-0 truncate text-[15px] text-ink">{row.niche} <span className="text-ink-muted">· {row.city}</span></span>
                          <span className="shrink-0 text-xs tabular-nums text-ink-faint">{row.result_count}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href="/search" className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-surface-raised px-4 text-sm text-ink transition-colors duration-150 hover:bg-line">
                  <Search className="h-4 w-4" strokeWidth={1.75} />{t("recent.new")}
                </Link>
              </section>
            </div>

            {proCrm ? (
              <p className="text-center text-sm text-ink-faint">
                {t("morning.pro")}{" "}
                <Link href="/settings" className="text-accent-ink transition-colors duration-150 hover:text-ink">{t("morning.settings")}</Link>
              </p>
            ) : plan !== "free" ? (
              <UpgradePrompt trigger="morning_email" className="mx-auto max-w-2xl" />
            ) : null}
          </div>
        )}
      </main>

      <LeadDrawer
        lead={openLead}
        proCrm={proCrm}
        currency={currency}
        templates={templates}
        onClose={() => setOpenId(null)}
        onPatch={patchLead}
        onDelete={deleteLead}
        onManageTemplates={() => setShowTemplates(true)}
        onActivityLogged={markActivity}
        closeLabel={t("close")}
      />

      {session && (
        <CallSession queue={session} proCrm={proCrm} templates={templates} onPatch={patchLead} onActivityLogged={markActivity} onClose={() => setSession(null)} />
      )}
      {showTemplates && <TemplatesDialog templates={templates} onChange={setTemplates} onClose={() => setShowTemplates(false)} />}
    </div>
  );
}

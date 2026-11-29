"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Download, LayoutGrid, List, Lock, MessageSquareText, Phone, PhoneCall, Plus, Search } from "lucide-react";
import { useSidebar } from "../SidebarContext";
import { FeatureUnlockScreen } from "@/components/FeatureUnlockScreen";
import { AppToast } from "@/components/ui/AppToast";
import ScoreNote from "@/components/ScoreNote";
import { CrmLeadDetail, type LeadPatch } from "@/components/crm/CrmLeadDetail";
import { PipelineOverview } from "@/components/crm/PipelineOverview";
import { CallSession } from "@/components/crm/CallSession";
import { TemplatesDialog } from "@/components/crm/TemplatesDialog";
import { UpgradePrompt, type UpgradeTrigger } from "@/components/crm/UpgradePrompt";
import { formatFollowUp } from "@/components/crm/FollowUpPicker";
import { useTimedToast } from "@/hooks/useTimedToast";
import { useUserDemosByKey } from "@/hooks/useUserDemosByKey";
import {
  ACTIVE_STATUSES, cityFromAddress, daysFromToday, formatMoney, isDueToday, isOpenStatus, normalizeStatus,
  STATUS_LABEL_KEYS, sumByCurrency, trackClient,
  type Lead, type MessageTemplate, type Status,
} from "@/components/crm/crm-constants";

type Filter = "ALL" | Status;
type Sort = "next" | "newest" | "oldest" | "score" | "name" | "value";
type View = "list" | "board";

const FILTERS: Filter[] = ["ALL", ...ACTIVE_STATUSES, "DESCARTADO"];

const STATUS_DOT: Record<Status, string> = {
  PENDIENTE: "bg-ink-faint",
  CONTACTADO: "bg-accent",
  INTERESADO: "bg-warning",
  CERRADO: "bg-success",
  DESCARTADO: "bg-line",
};

function toPatchBody(patch: LeadPatch) {
  return patch;
}

export default function CRM() {
  const t = useTranslations("crm");
  const tp = useTranslations("crmPro");
  const tf = useTranslations("crmPro.followUp");
  const tResults = useTranslations("dashboard.results");
  const locale = useLocale();
  const { plan, limits, currency } = useSidebar();
  const proCrm = Boolean(limits?.proCrm);
  const activeLimit = limits?.activeLeads ?? -1;
  const { toast, show: showToast, dismiss: dismissToast } = useTimedToast();
  const { getSlug: getDemoSlug, rememberSlug: rememberDemoSlug } = useUserDemosByKey(plan !== "free");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");
  const [sort, setSort] = useState<Sort>("next");
  const [view, setView] = useState<View>("list");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [session, setSession] = useState<Lead[] | null>(null);
  const [toolbarPrompt, setToolbarPrompt] = useState<UpgradeTrigger | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const isFree = limits ? limits.plan === "free" : plan === "free";
  const ready = limits !== null;

  useEffect(() => {
    if (!ready || isFree) {
      if (ready) setLoading(false);
      return;
    }
    const controller = new AbortController();
    fetch("/api/leads", { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error("load_failed"); return response.json(); })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error("invalid_data");
        setLeads(data.map((lead: Lead) => ({ ...lead, status: normalizeStatus(lead.status) })));
        setError(false);
      })
      .catch((reason) => { if (reason.name !== "AbortError") setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [ready, isFree]);

  useEffect(() => {
    if (!proCrm) return;
    fetch("/api/templates").then((r) => (r.ok ? r.json() : [])).then((data) => Array.isArray(data) && setTemplates(data)).catch(() => {});
  }, [proCrm]);

  useEffect(() => {
    if (!mobileDetailOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setMobileDetailOpen(false); };
    const closeOnDesktop = () => { if (window.innerWidth >= 1280) setMobileDetailOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", closeOnDesktop);
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", closeOnDesktop);
    };
  }, [mobileDetailOpen]);

  const counts = useMemo(() => {
    const next = { ALL: 0, PENDIENTE: 0, CONTACTADO: 0, INTERESADO: 0, CERRADO: 0, DESCARTADO: 0 };
    leads.forEach((lead) => { next[normalizeStatus(lead.status)] += 1; });
    next.ALL = leads.length - next.DESCARTADO;
    return next;
  }, [leads]);

  const openCount = counts.PENDIENTE + counts.CONTACTADO + counts.INTERESADO;
  const atCap = activeLimit >= 0 && openCount >= activeLimit;

  const visibleLeads = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(locale);
    const followUpTime = (lead: Lead) => (lead.nextFollowUpAt ? new Date(lead.nextFollowUpAt).getTime() : Number.POSITIVE_INFINITY);
    return leads
      .filter((lead) => (filter === "ALL" ? normalizeStatus(lead.status) !== "DESCARTADO" : normalizeStatus(lead.status) === filter))
      .filter((lead) => !needle || [lead.name, lead.address, lead.phone, lead.notes].some((value) => value?.toLocaleLowerCase(locale).includes(needle)))
      .sort((a, b) => {
        if (sort === "score") return b.score - a.score || a.name.localeCompare(b.name, locale);
        if (sort === "name") return a.name.localeCompare(b.name, locale);
        if (sort === "value") return (b.dealValue ?? -1) - (a.dealValue ?? -1);
        if (sort === "next") {
          // Due follow-ups first, then fresh leads by potential, closed last.
          const rank = (lead: Lead) => (isOpenStatus(normalizeStatus(lead.status)) ? 0 : 1);
          return rank(a) - rank(b) || followUpTime(a) - followUpTime(b) || b.score - a.score;
        }
        const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return sort === "oldest" ? -diff : diff;
      });
  }, [leads, filter, query, sort, locale]);

  const selectedLead = leads.find((lead) => lead.id === selectedId) ?? null;

  const patchLead = useCallback(async (id: string, patch: LeadPatch): Promise<string | null> => {
    const previous = leads.find((lead) => lead.id === id);
    if (!previous) return "not_found";
    setLeads((current) => current.map((lead) => (lead.id === id ? { ...lead, ...patch } : lead)));
    try {
      const response = await fetch("/api/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: id, ...toPatchBody(patch) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setLeads((current) => current.map((lead) => (lead.id === id ? previous : lead)));
        return typeof data.error === "string" ? data.error : "failed";
      }
      setLeads((current) => current.map((lead) => (lead.id === id ? { ...lead, ...data, status: normalizeStatus(data.status ?? lead.status) } : lead)));
      return null;
    } catch {
      setLeads((current) => current.map((lead) => (lead.id === id ? previous : lead)));
      return "failed";
    }
  }, [leads]);

  const setStatusQuick = async (id: string, status: Status) => {
    const error = await patchLead(id, { status });
    if (error === "lead_cap") setToolbarPrompt("lead_cap");
  };

  const markActivity = useCallback((leadId: string, at: string) => {
    setLeads((current) => current.map((lead) => (lead.id === leadId ? { ...lead, lastActivityAt: at } : lead)));
  }, []);

  const deleteLead = (id: string) => {
    setLeads((current) => current.filter((lead) => lead.id !== id));
    setSelectedId(null);
    setMobileDetailOpen(false);
    fetch("/api/leads", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ leadId: id }) }).catch(() => {});
  };

  const openLead = (id: string) => {
    setSelectedId(id);
    setMobileDetailOpen(window.matchMedia("(max-width: 1279px)").matches);
  };

  const startSession = (mode: "due" | "new" | "all") => {
    const open = leads.filter((lead) => isOpenStatus(normalizeStatus(lead.status)) && lead.phone);
    const due = open.filter(isDueToday).sort((a, b) => new Date(a.nextFollowUpAt!).getTime() - new Date(b.nextFollowUpAt!).getTime());
    const fresh = open.filter((lead) => normalizeStatus(lead.status) === "PENDIENTE" && !isDueToday(lead)).sort((a, b) => b.score - a.score);
    const queue = (mode === "due" ? due : mode === "new" ? fresh : [...due, ...fresh]).slice(0, 40);
    if (queue.length === 0) {
      showToast({ variant: "info", title: tp("call.emptyQueueTitle"), subtitle: tp("call.emptyQueueBody") });
      return;
    }
    setSelectedId(null);
    setMobileDetailOpen(false);
    setSession(queue);
  };

  const exportCsv = () => {
    if (!proCrm) {
      setToolbarPrompt("export");
      trackClient("pro_feature_attempted", { feature: "export", surface: "crm_toolbar" });
      return;
    }
    window.location.href = "/api/leads/export";
  };

  const openTemplates = () => {
    if (!proCrm) {
      setToolbarPrompt("templates");
      trackClient("pro_feature_attempted", { feature: "templates", surface: "crm_toolbar" });
      return;
    }
    setShowTemplates(true);
  };

  const followUpText = (lead: Lead) => {
    if (!lead.nextFollowUpAt || !isOpenStatus(normalizeStatus(lead.status))) return null;
    return formatFollowUp(lead.nextFollowUpAt, locale, tf);
  };

  const detail = selectedLead && (
    <CrmLeadDetail
      key={selectedLead.id}
      lead={selectedLead}
      proCrm={proCrm}
      currency={currency}
      templates={templates}
      onClose={() => { setSelectedId(null); setMobileDetailOpen(false); }}
      onPatch={patchLead}
      onDelete={deleteLead}
      onDemoToast={showToast}
      onManageTemplates={() => setShowTemplates(true)}
      onActivityLogged={markActivity}
      existingDemoSlug={getDemoSlug(selectedLead.name, selectedLead.address)}
      onDemoSlugKnown={(slug) => rememberDemoSlug(selectedLead.name, selectedLead.address, slug)}
    />
  );

  if (ready && isFree) return <FeatureUnlockScreen feature="crm" />;

  const columnTotals = (status: Status) => sumByCurrency(leads.filter((lead) => normalizeStatus(lead.status) === status), currency);

  return (
    <div className="huntly-portal h-full overflow-y-auto">
      <AppToast toast={toast} onDismiss={dismissToast} dismissLabel={tResults("toastDismiss")} />
      <main className="mx-auto w-full max-w-[1600px] px-4 pb-24 pt-8 sm:px-6 lg:px-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <h1 className="font-display text-[clamp(30px,3.4vw,44px)] font-medium leading-[1.05] text-ink">{t("title")}</h1>
            <p className="mt-2 max-w-xl text-[15px] text-ink-muted">{tp("subtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={openTemplates} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm text-ink-muted transition-colors duration-150 hover:bg-surface hover:text-ink">
              {proCrm ? <MessageSquareText className="h-4 w-4" strokeWidth={1.75} /> : <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />}{tp("toolbar.templates")}
            </button>
            <button type="button" onClick={exportCsv} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm text-ink-muted transition-colors duration-150 hover:bg-surface hover:text-ink">
              {proCrm ? <Download className="h-4 w-4" strokeWidth={1.75} /> : <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />}{tp("toolbar.export")}
            </button>
            <Link href="/search" className="inline-flex h-11 items-center gap-2 rounded-full bg-surface-raised px-5 text-sm text-ink transition-colors duration-150 hover:bg-line"><Plus className="h-4 w-4" strokeWidth={1.75} />{t("searchLeads")}</Link>
            {leads.length > 0 && (
              <button type="button" onClick={() => startSession("all")} className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">
                <PhoneCall className="h-4 w-4" strokeWidth={1.75} />{tp("toolbar.call")}
              </button>
            )}
          </div>
        </header>

        {toolbarPrompt && <UpgradePrompt trigger={toolbarPrompt} onDismiss={() => setToolbarPrompt(null)} className="mb-6 max-w-2xl" />}

        {loading || !ready ? (
          <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]" aria-busy="true" aria-label={t("loading")}>
            <div className="h-[260px] animate-pulse rounded-[28px] bg-surface" />
            <div className="h-[260px] animate-pulse rounded-[28px] bg-surface" />
          </div>
        ) : error ? (
          <div className="rounded-[28px] bg-surface p-8 text-center text-[15px] text-ink-muted">{t("loadError")}</div>
        ) : leads.length === 0 ? (
          <section className="max-w-2xl rounded-[28px] bg-surface p-8 shadow-soft sm:p-10">
            <h2 className="font-display text-2xl font-medium text-ink">{t("emptyPortfolioTitle")}</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{tp("emptyBody")}</p>
            <Link href="/search" className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover"><Plus className="h-4 w-4" strokeWidth={1.75} />{t("searchLeads")}</Link>
          </section>
        ) : (
          <>
            <PipelineOverview leads={leads} proCrm={proCrm} activeLimit={activeLimit} currency={currency} onOpenLead={openLead} onStartSession={startSession} />

            {atCap && !toolbarPrompt && <UpgradePrompt trigger="lead_cap" className="mt-6 max-w-2xl" />}

            <div className="mt-10 grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
              <section className="min-w-0" aria-label={t("portfolioList")}>
                <div className="mb-4 flex flex-wrap items-center gap-2" role="toolbar" aria-label={t("portfolioList")}>
                  <div className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 pb-1">
                    {FILTERS.map((item) => (
                      <button key={item} type="button" onClick={() => setFilter(item)} aria-pressed={filter === item} className={`inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-sm transition-colors duration-150 ${filter === item ? "bg-ink text-canvas" : "text-ink-muted hover:bg-surface hover:text-ink"}`}>
                        {item === "ALL" ? t("allActive") : t(STATUS_LABEL_KEYS[item])}
                        <span className={`tabular-nums text-xs ${filter === item ? "text-canvas/70" : "text-ink-faint"}`}>{counts[item]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label className="relative block min-w-0 flex-1 sm:max-w-md">
                    <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" strokeWidth={1.75} />
                    <span className="sr-only">{t("searchPortfolio")}</span>
                    <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchPortfolio")} className="h-11 w-full rounded-full bg-surface pl-11 pr-4 text-sm text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent" />
                  </label>
                  <div className="flex items-center gap-2 sm:ml-auto">
                    <label className="sr-only" htmlFor="crm-sort">{t("sortLabel")}</label>
                    <select id="crm-sort" value={sort} onChange={(event) => setSort(event.target.value as Sort)} className="h-11 rounded-full bg-surface px-4 text-sm text-ink focus:outline focus:outline-2 focus:outline-accent">
                      <option value="next">{tp("sortNext")}</option>
                      <option value="newest">{t("sortNewest")}</option>
                      <option value="oldest">{t("sortOldest")}</option>
                      <option value="score">{t("sortScore")}</option>
                      <option value="name">{t("sortName")}</option>
                      {proCrm && <option value="value">{tp("sortValue")}</option>}
                    </select>
                    <div className="flex rounded-full bg-surface p-1" role="radiogroup" aria-label={tp("view.label")}>
                      {(["list", "board"] as View[]).map((item) => (
                        <button key={item} type="button" role="radio" aria-checked={view === item} aria-label={tp(`view.${item}`)} title={tp(`view.${item}`)} onClick={() => setView(item)} className={`inline-flex h-9 w-10 items-center justify-center rounded-full transition-colors duration-150 ${view === item ? "bg-surface-raised text-ink" : "text-ink-faint hover:text-ink"}`}>
                          {item === "list" ? <List className="h-4 w-4" strokeWidth={1.75} /> : <LayoutGrid className="h-4 w-4" strokeWidth={1.75} />}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {view === "board" ? (
                  <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 2xl:grid-cols-4">
                    {ACTIVE_STATUSES.map((status) => {
                      const items = visibleLeads.filter((lead) => normalizeStatus(lead.status) === status);
                      const totals = columnTotals(status);
                      return (
                        <div
                          key={status}
                          onDragOver={(event) => { if (dragId) event.preventDefault(); }}
                          onDrop={(event) => { event.preventDefault(); if (dragId) setStatusQuick(dragId, status); setDragId(null); }}
                          className={`w-[78vw] max-w-[320px] shrink-0 snap-start rounded-[24px] p-3 transition-colors duration-150 sm:w-auto sm:max-w-none ${dragId ? "bg-surface/80" : "bg-surface/50"}`}
                        >
                          <div className="flex items-baseline justify-between gap-2 px-2 pb-3 pt-1">
                            <p className="inline-flex items-center gap-2 text-sm text-ink"><span className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} aria-hidden />{t(STATUS_LABEL_KEYS[status])}<span className="tabular-nums text-ink-faint">{items.length}</span></p>
                            {proCrm && Object.keys(totals).length > 0 && <p className="truncate text-xs tabular-nums text-ink-faint">{Object.entries(totals).map(([code, value]) => formatMoney(value, code, locale)).join(" · ")}</p>}
                          </div>
                          <div className="space-y-2">
                            {items.length === 0 && <p className="px-2 py-6 text-center text-xs text-ink-faint">{t("emptyColumnShort")}</p>}
                            {items.map((lead) => {
                              const next = followUpText(lead);
                              return (
                                <button
                                  key={lead.id}
                                  type="button"
                                  draggable
                                  onDragStart={() => setDragId(lead.id)}
                                  onDragEnd={() => setDragId(null)}
                                  onClick={() => openLead(lead.id)}
                                  className={`block w-full rounded-[18px] p-4 text-left shadow-soft transition-[background-color,transform] duration-150 hover:-translate-y-0.5 ${selectedId === lead.id ? "bg-accent-soft" : "bg-surface-raised"} ${dragId === lead.id ? "opacity-50" : ""}`}
                                >
                                  <span className="flex items-start justify-between gap-2">
                                    <span className="min-w-0 text-[15px] leading-snug text-ink">{lead.name}</span>
                                    <ScoreNote score={lead.score} />
                                  </span>
                                  <span className="mt-1 block truncate text-xs text-ink-muted">{cityFromAddress(lead.address)}</span>
                                  {(next || (proCrm && lead.dealValue)) && (
                                    <span className="mt-3 flex items-center justify-between gap-2 text-xs">
                                      <span className={next && daysFromToday(lead.nextFollowUpAt!) <= 0 ? "text-warning" : "text-ink-faint"}>{next ?? ""}</span>
                                      {proCrm && lead.dealValue ? <span className="tabular-nums text-ink">{formatMoney(lead.dealValue, lead.dealCurrency || currency, locale)}</span> : null}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : visibleLeads.length === 0 ? (
                  <div className="rounded-[28px] bg-surface px-5 py-14 text-center text-[15px] text-ink-muted">{t("noMatches")}</div>
                ) : (
                  <ul className="space-y-1.5">
                    {visibleLeads.map((lead) => {
                      const status = normalizeStatus(lead.status);
                      const next = followUpText(lead);
                      const due = Boolean(next) && daysFromToday(lead.nextFollowUpAt!) <= 0;
                      const cleanPhone = lead.phone?.replace(/[^0-9+]/g, "") ?? "";
                      return (
                        <li key={lead.id} className={`group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-[20px] px-4 py-3.5 transition-colors duration-150 sm:px-5 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto] ${selectedId === lead.id ? "bg-accent-soft" : "bg-surface hover:bg-surface-raised"}`}>
                          <button type="button" onClick={() => openLead(lead.id)} className="min-w-0 text-left">
                            <span className="flex min-w-0 items-center gap-2.5">
                              <span className="truncate text-[15px] text-ink">{lead.name}</span>
                              <ScoreNote score={lead.score} className="hidden sm:inline-flex" />
                            </span>
                            <span className="mt-0.5 block truncate text-[13px] text-ink-muted">{cityFromAddress(lead.address)}{lead.hasWebsite ? ` · ${t("hasWeb")}` : ` · ${tp("noWebsite")}`}</span>
                          </button>
                          <span className="hidden items-center gap-2 text-sm text-ink-muted lg:inline-flex"><span className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} aria-hidden />{t(STATUS_LABEL_KEYS[status])}</span>
                          <span className={`hidden text-sm lg:block ${due ? "text-warning" : "text-ink-faint"}`}>{next ?? (proCrm ? "—" : "")}</span>
                          <span className="hidden text-sm tabular-nums text-ink lg:block">{proCrm && lead.dealValue ? formatMoney(lead.dealValue, lead.dealCurrency || currency, locale) : ""}</span>
                          <span className="flex items-center justify-end gap-1">
                            <span className={`text-xs lg:hidden ${due ? "text-warning" : "text-ink-faint"}`}>{next ?? t(STATUS_LABEL_KEYS[status])}</span>
                            {lead.phone && (
                              <a href={`tel:${cleanPhone}`} aria-label={`${t("call")} ${lead.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-line hover:text-ink">
                                <Phone className="h-4 w-4" strokeWidth={1.75} />
                              </a>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>

              <div className="hidden h-[min(860px,calc(100dvh-120px))] overflow-hidden rounded-[28px] bg-surface shadow-soft xl:sticky xl:top-6 xl:block">
                {selectedLead && !mobileDetailOpen ? detail : (
                  <div className="flex h-full flex-col items-center justify-center px-10 text-center">
                    <p className="font-display text-lg font-medium text-ink">{t("selectLead")}</p>
                    <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink-muted">{tp("selectLeadHint")}</p>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      {selectedLead && mobileDetailOpen && (
        <div className="fixed inset-0 z-50 xl:hidden">
          <button type="button" aria-label={t("closeDetails")} onClick={() => setMobileDetailOpen(false)} className="absolute inset-0 bg-black/60" />
          <div role="dialog" aria-modal="true" aria-label={t("leadDetails")} className="absolute inset-y-0 right-0 w-full max-w-[440px] shadow-float">{detail}</div>
        </div>
      )}

      {session && (
        <CallSession
          queue={session}
          proCrm={proCrm}
          templates={templates}
          onPatch={patchLead}
          onActivityLogged={markActivity}
          onClose={() => setSession(null)}
        />
      )}

      {showTemplates && <TemplatesDialog templates={templates} onChange={setTemplates} onClose={() => setShowTemplates(false)} />}
    </div>
  );
}

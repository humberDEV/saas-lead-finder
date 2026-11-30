"use client";

import { useEffect, useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { EmptyState } from "@/components/app/EmptyState";
import { AnimatePresence, motion } from "framer-motion";
import { useLocale, useTranslations } from "next-intl";
import { ArrowRight, CalendarClock, Download, Lock, MessageCircle, MessageSquareText, Phone, PhoneCall, Plus, Search, X } from "lucide-react";
import { useSidebar } from "@/app/[locale]/(app)/SidebarContext";
import { useTeam, personInitial, personLabel } from "@/hooks/useTeam";
import { useLeads } from "@/hooks/useLeads";
import { useTimedToast } from "@/hooks/useTimedToast";
import { useMessages } from "@/hooks/useMessages";
import { AppToast } from "@/components/ui/AppToast";
import ScoreNote from "@/components/ScoreNote";
import { CallSession } from "./CallSession";
import { LeadDrawer } from "./LeadDrawer";
import { TemplatesDialog } from "./TemplatesDialog";
import { UpgradePrompt, type UpgradeTrigger } from "./UpgradePrompt";
import { followUpInDays, formatFollowUp } from "./FollowUpPicker";
import {
  cityFromAddress, daysFromToday, daysSince, isDueToday, isOpenStatus, normalizeStatus, touchLead, trackClient, type Lead,
} from "./crm-constants";

type Tab = "today" | "new" | "noAnswer" | "discarded";
type Sort = "score" | "newest" | "next";

const TABS: Tab[] = ["today", "new", "noAnswer", "discarded"];

/**
 * Guardados: everything saved from search that hasn't said yes yet.
 * A work queue, not a database: call, mark the outcome, move on.
 */
export default function SavedView() {
  const t = useTranslations("saved");
  const tf = useTranslations("crmPro.followUp");
  const locale = useLocale();
  const { limits, currency, actorId } = useSidebar();
  const team = useTeam();
  const tt = useTranslations("team");
  const [mine, setMine] = useState(false);
  const { leads, loading, error, templates, setTemplates, patchLead, markActivity, deleteLead, proCrm } = useLeads();
  const { toast, show: showToast, dismiss: dismissToast } = useTimedToast();
  const { whatsappFor } = useMessages();
  const [tab, setTab] = useState<Tab>("new");
  const [tabTouched, setTabTouched] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("score");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [session, setSession] = useState<Lead[] | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [prompt, setPrompt] = useState<UpgradeTrigger | null>(null);

  const groups = useMemo(() => {
    const g: Record<Tab, Lead[]> = { today: [], new: [], noAnswer: [], discarded: [] };
    for (const lead of leads) {
      const status = normalizeStatus(lead.status);
      if (status === "DESCARTADO") g.discarded.push(lead);
      else if (status === "PENDIENTE" || status === "CONTACTADO") {
        if (isDueToday(lead)) g.today.push(lead);
        else if (status === "PENDIENTE") g.new.push(lead);
        else g.noAnswer.push(lead);
      }
    }
    return g;
  }, [leads]);

  // Open on "Hoy toca" when something is due, unless the user picked a tab.
  useEffect(() => {
    if (!tabTouched && !loading) setTab(groups.today.length ? "today" : "new");
  }, [loading, groups.today.length, tabTouched]);

  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(locale);
    const followUp = (lead: Lead) => (lead.nextFollowUpAt ? new Date(lead.nextFollowUpAt).getTime() : Number.POSITIVE_INFINITY);
    return groups[tab]
      .filter((lead) => !needle || [lead.name, lead.address, lead.phone, lead.notes].some((v) => v?.toLocaleLowerCase(locale).includes(needle)))
      .filter((lead) => !mine || lead.assignedTo === actorId)
      .sort((a, b) => {
        if (sort === "newest") return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        if (sort === "next" || tab === "today") return followUp(a) - followUp(b) || b.score - a.score;
        return b.score - a.score;
      });
  }, [groups, tab, query, sort, locale, mine, actorId]);

  const openCount = leads.filter((lead) => isOpenStatus(normalizeStatus(lead.status))).length;
  const cap = limits?.activeLeads ?? -1;
  const atCap = cap >= 0 && openCount >= cap;
  const openLead = leads.find((lead) => lead.id === openId) ?? null;

  const pick = (next: Tab) => { setTab(next); setTabTouched(true); setSelected(new Set()); };

  const interested = async (lead: Lead) => {
    const err = await patchLead(lead.id, { status: "INTERESADO" });
    if (err === "lead_cap") return setPrompt("lead_cap");
    if (!err) showToast({ variant: "success", title: t("toast.movedTitle", { name: lead.name }), subtitle: t("toast.movedSub") });
  };
  const noAnswer = async (lead: Lead) => {
    await patchLead(lead.id, proCrm ? { status: "CONTACTADO", nextFollowUpAt: followUpInDays(2) } : { status: "CONTACTADO" });
  };
  const discard = (lead: Lead) => patchLead(lead.id, { status: "DESCARTADO" });
  const restore = (lead: Lead) => patchLead(lead.id, { status: "PENDIENTE" }).then((err) => { if (err === "lead_cap") setPrompt("lead_cap"); });

  const toggle = (id: string) => setSelected((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const selectedLeads = visible.filter((lead) => selected.has(lead.id));

  const bulk = async (action: "discard" | "tomorrow" | "call") => {
    if (action === "call") {
      const queue = selectedLeads.filter((lead) => lead.phone);
      if (queue.length) setSession(queue);
      return;
    }
    if (action === "tomorrow" && !proCrm) {
      setPrompt("follow_up");
      trackClient("pro_feature_attempted", { feature: "follow_up", surface: "saved_bulk" });
      return;
    }
    await Promise.all(selectedLeads.map((lead) => patchLead(lead.id, action === "discard" ? { status: "DESCARTADO" } : { nextFollowUpAt: followUpInDays(1) })));
    setSelected(new Set());
  };

  const callThese = () => {
    const queue = visible.filter((lead) => lead.phone && normalizeStatus(lead.status) !== "DESCARTADO").slice(0, 40);
    if (queue.length) setSession(queue);
  };

  const lastAttempt = (lead: Lead) => {
    const days = daysSince(lead.lastActivityAt);
    if (days === null) return normalizeStatus(lead.status) === "PENDIENTE" ? t("row.neverCalled") : t("row.noAnswer");
    if (days === 0) return t("row.today");
    return t("row.daysAgo", { count: days });
  };

  const exportCsv = () => {
    if (!proCrm) { setPrompt("export"); trackClient("pro_feature_attempted", { feature: "export", surface: "saved" }); return; }
    window.location.href = "/api/leads/export";
  };
  const openTemplates = () => {
    if (!proCrm) { setPrompt("templates"); trackClient("pro_feature_attempted", { feature: "templates", surface: "saved" }); return; }
    setShowTemplates(true);
  };

  return (
    <div className="h-full overflow-y-auto">
      <AppToast toast={toast} onDismiss={dismissToast} dismissLabel={t("close")} />
      <main className="mx-auto w-full max-w-[1200px] px-4 pb-32 pt-8 sm:px-6 lg:px-10 lg:pt-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <h1 className="font-display text-[clamp(30px,3.4vw,42px)] font-medium leading-[1.08] tracking-[-0.025em] text-ink">{t("title")}</h1>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-muted">{t("subtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={openTemplates} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm text-ink-muted transition-colors duration-150 hover:bg-surface hover:text-ink">
              {proCrm ? <MessageSquareText className="h-4 w-4" strokeWidth={1.75} /> : <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />}{t("templates")}
            </button>
            <button type="button" onClick={exportCsv} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm text-ink-muted transition-colors duration-150 hover:bg-surface hover:text-ink">
              {proCrm ? <Download className="h-4 w-4" strokeWidth={1.75} /> : <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />}{t("export")}
            </button>
            <Link href="/search" className="inline-flex h-11 items-center gap-2 rounded-full bg-surface-raised px-5 text-sm text-ink transition-colors duration-150 hover:bg-line">
              <Plus className="h-4 w-4" strokeWidth={1.75} />{t("findMore")}
            </Link>
          </div>
        </header>

        {(prompt || atCap) && <UpgradePrompt trigger={prompt ?? "lead_cap"} onDismiss={prompt ? () => setPrompt(null) : undefined} className="mb-6 max-w-2xl" />}

        {loading ? (
          <div className="space-y-2" aria-busy="true">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-[68px] animate-pulse rounded-[20px] bg-surface" />)}</div>
        ) : error ? (
          <p className="rounded-[28px] bg-surface p-8 text-center text-[15px] text-ink-muted">{t("loadError")}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="tablist" aria-label={t("title")} className="-mx-1 flex max-w-full gap-1 overflow-x-auto px-1 pb-1">
                {TABS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    role="tab"
                    aria-selected={tab === item}
                    onClick={() => pick(item)}
                    className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm transition-colors duration-150 ${tab === item ? "bg-ink text-canvas" : "text-ink-muted hover:bg-surface hover:text-ink"}`}
                  >
                    {t(`tabs.${item}`)}
                    <span className={`tabular-nums text-xs ${tab === item ? "text-canvas/70" : item === "today" && groups.today.length ? "text-warning" : "text-ink-faint"}`}>{groups[item].length}</span>
                  </button>
                ))}
              </div>
              {tab !== "discarded" && visible.some((lead) => lead.phone) && (
                <button type="button" onClick={callThese} className="group inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">
                  <PhoneCall className="h-4 w-4" strokeWidth={1.75} />{t("callThese", { count: Math.min(40, visible.filter((l) => l.phone).length) })}
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.75} />
                </button>
              )}
            </div>

            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="relative block min-w-0 flex-1 sm:max-w-md">
                <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" strokeWidth={1.75} />
                <span className="sr-only">{t("search")}</span>
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("search")} className="h-11 w-full rounded-full bg-surface pl-11 pr-4 text-sm text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent" />
              </label>
              {team.length > 0 && (
                <button type="button" aria-pressed={mine} onClick={() => setMine((value) => !value)}
                  className={`inline-flex h-11 shrink-0 items-center rounded-full px-5 text-sm transition-colors duration-150 ${mine ? "bg-accent text-on-accent" : "bg-surface text-ink-muted hover:text-ink"}`}>
                  {tt("mine")}
                </button>
              )}
              <label className="sr-only" htmlFor="saved-sort">{t("sort.label")}</label>
              <select id="saved-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-11 rounded-full bg-surface px-4 text-sm text-ink focus:outline focus:outline-2 focus:outline-accent sm:ml-auto">
                <option value="score">{t("sort.score")}</option>
                <option value="newest">{t("sort.newest")}</option>
                <option value="next">{t("sort.next")}</option>
              </select>
            </div>

            {visible.length === 0 ? (
              <div className="mt-6">
                <EmptyState
                  title={t(`empty.${tab}.title`)}
                  body={t(`empty.${tab}.body`)}
                  action={(tab === "new" || leads.length === 0) ? (
                    <Link href="/search" className="inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 text-[15px] font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">
                      <Search className="h-4 w-4" strokeWidth={1.75} />{t("findMore")}
                    </Link>
                  ) : undefined}
                />
              </div>
            ) : (
              <ul className="mt-5 space-y-1.5">
                <AnimatePresence initial={false}>
                  {visible.map((lead) => {
                    const phone = lead.phone?.replace(/[^0-9+]/g, "") ?? "";
                    const next = lead.nextFollowUpAt ? formatFollowUp(lead.nextFollowUpAt, locale, tf) : null;
                    const due = lead.nextFollowUpAt ? daysFromToday(lead.nextFollowUpAt) <= 0 : false;
                    const checked = selected.has(lead.id);
                    const discarded = normalizeStatus(lead.status) === "DESCARTADO";
                    return (
                      <motion.li
                        key={lead.id}
                        layout
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: 48, transition: { duration: 0.22 } }}
                        transition={{ duration: 0.18 }}
                        className={`group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-[20px] px-3 py-3 transition-colors duration-150 sm:px-4 lg:grid-cols-[auto_minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] ${checked ? "bg-accent-soft" : "bg-surface hover:bg-surface-raised"}`}
                      >
                        <label className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full hover:bg-line">
                          <span className="sr-only">{t("select", { name: lead.name })}</span>
                          <input type="checkbox" checked={checked} onChange={() => toggle(lead.id)} className="h-4 w-4 accent-[rgb(var(--c-accent))]" />
                        </label>
                        <button type="button" onClick={() => setOpenId(lead.id)} className="min-w-0 text-left">
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className="truncate text-[15px] text-ink">{lead.name}</span>
                            <ScoreNote score={lead.score} className="hidden sm:inline-flex" />
                            {team.length > 0 && lead.assignedTo && (() => {
                              const person = team.find((p) => p.id === lead.assignedTo);
                              return person ? <span title={tt("assignedToName", { name: personLabel(person) })} className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-surface-raised text-[11px] text-ink-muted">{personInitial(person)}</span> : null;
                            })()}
                          </span>
                          <span className="mt-0.5 block truncate text-[13px] text-ink-muted">{cityFromAddress(lead.address)}{lead.scoreLabel ? ` · ${lead.scoreLabel}` : ""}</span>
                        </button>
                        <span className="hidden text-sm text-ink-muted lg:block">{lastAttempt(lead)}</span>
                        <span className={`hidden items-center gap-1.5 text-sm lg:inline-flex ${due ? "text-warning" : "text-ink-faint"}`}>
                          {next && <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />}{next ?? "—"}
                        </span>
                        <span className="col-span-3 flex items-center justify-end gap-1 lg:col-span-1">
                          {discarded ? (
                            <button type="button" onClick={() => restore(lead)} className="inline-flex h-9 items-center rounded-full px-3.5 text-sm text-accent-ink transition-colors duration-150 hover:bg-line hover:text-ink">{t("row.restore")}</button>
                          ) : (
                            <>
                              {lead.phone && lead.hasWhatsapp && (
                                <a href={`https://wa.me/${phone}?text=${encodeURIComponent(whatsappFor(lead))}`} target="_blank" rel="noopener noreferrer" onClick={() => touchLead(lead.id, "whatsapp")} aria-label={`WhatsApp ${lead.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-line hover:text-ink">
                                  <MessageCircle className="h-4 w-4" strokeWidth={1.75} />
                                </a>
                              )}
                              {lead.phone && (
                                <a href={`tel:${phone}`} onClick={() => touchLead(lead.id, "call")} aria-label={`${t("row.call")} ${lead.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-surface-raised text-ink transition-colors duration-150 hover:bg-accent hover:text-on-accent">
                                  <Phone className="h-4 w-4" strokeWidth={1.75} />
                                </a>
                              )}
                              <button type="button" onClick={() => noAnswer(lead)} className="hidden h-9 items-center rounded-full px-3 text-sm text-ink-muted transition-colors duration-150 hover:bg-line hover:text-ink sm:inline-flex">{t("row.noAnswerBtn")}</button>
                              <button type="button" onClick={() => interested(lead)} className="group/btn inline-flex h-9 items-center gap-1.5 rounded-full bg-accent-soft px-3.5 text-sm text-accent-ink transition-colors duration-150 hover:bg-accent hover:text-on-accent">
                                {t("row.interested")}<ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover/btn:translate-x-0.5" strokeWidth={1.75} />
                              </button>
                              <button type="button" onClick={() => discard(lead)} aria-label={t("row.discard", { name: lead.name })} title={t("row.discardTitle")} className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-line hover:text-danger">
                                <X className="h-4 w-4" strokeWidth={1.75} />
                              </button>
                            </>
                          )}
                        </span>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            )}
          </>
        )}
      </main>

      {/* Bulk bar */}
      <AnimatePresence>
        {selected.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-x-3 bottom-[76px] z-40 mx-auto flex max-w-2xl flex-wrap items-center gap-2 rounded-[24px] bg-surface-raised p-2 pl-5 shadow-float md:bottom-6"
          >
            <span className="mr-auto text-sm text-ink">{t("bulk.count", { count: selected.size })}</span>
            <button type="button" onClick={() => bulk("call")} className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover"><PhoneCall className="h-4 w-4" strokeWidth={1.75} />{t("bulk.call")}</button>
            <button type="button" onClick={() => bulk("tomorrow")} className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm text-ink transition-colors duration-150 hover:bg-line">{!proCrm && <Lock className="h-3 w-3" strokeWidth={1.75} />}{t("bulk.tomorrow")}</button>
            {tab !== "discarded" && <button type="button" onClick={() => bulk("discard")} className="inline-flex h-10 items-center rounded-full px-4 text-sm text-ink transition-colors duration-150 hover:bg-line hover:text-danger">{t("bulk.discard")}</button>}
            <button type="button" onClick={() => setSelected(new Set())} aria-label={t("bulk.clear")} className="inline-flex h-10 w-10 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-line hover:text-ink"><X className="h-4 w-4" strokeWidth={1.75} /></button>
          </motion.div>
        )}
      </AnimatePresence>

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
      {session && <CallSession queue={session} proCrm={proCrm} templates={templates} onPatch={patchLead} onActivityLogged={markActivity} onClose={() => setSession(null)} />}
      {showTemplates && <TemplatesDialog templates={templates} onChange={setTemplates} onClose={() => setShowTemplates(false)} />}
    </div>
  );
}

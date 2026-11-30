"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { EmptyState } from "@/components/app/EmptyState";
import confetti from "canvas-confetti";
import {
  DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from "@dnd-kit/core";
import { useLocale, useTranslations } from "next-intl";
import { CalendarClock, Columns3, List, Lock, Trophy } from "lucide-react";
import { useSidebar } from "@/app/[locale]/(app)/SidebarContext";
import { useLeads } from "@/hooks/useLeads";
import ScoreNote from "@/components/ScoreNote";
import { useTeam, personInitial, personLabel } from "@/hooks/useTeam";
import { CreateQuoteButton } from "@/components/quotes/CreateQuoteButton";
import { QuoteAcceptanceNotices } from "@/components/quotes/QuoteAcceptanceNotices";
import { LeadDrawer } from "./LeadDrawer";
import { TemplatesDialog } from "./TemplatesDialog";
import { UpgradePrompt, type UpgradeTrigger } from "./UpgradePrompt";
import { formatFollowUp } from "./FollowUpPicker";
import {
  cityFromAddress, daysFromToday, daysSince, formatMoney, normalizeStatus, SALES_STATUSES, STATUS_DOT, STATUS_LABEL_KEYS,
  sumByCurrency, trackClient, type Lead, type Status,
} from "./crm-constants";

type View = "board" | "won";
const STALE_DAYS = 7;

function Money({ totals, locale, empty = "–" }: { totals: Record<string, number>; locale: string; empty?: string }) {
  const entries = Object.entries(totals);
  return <>{entries.length ? entries.map(([code, value]) => formatMoney(value, code, locale)).join(" · ") : empty}</>;
}

function celebrate() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#9d84ff", "#6ed296", "#f0be46", "#ffffff"];
  confetti({ particleCount: 90, spread: 70, startVelocity: 38, origin: { y: 0.7 }, colors, scalar: 0.9, ticks: 160 });
  window.setTimeout(() => confetti({ particleCount: 50, spread: 100, startVelocity: 28, origin: { y: 0.6 }, colors, scalar: 0.8, ticks: 140 }), 160);
}

function Card({ lead, proCrm, currency, locale, onOpen, dragging = false }: {
  lead: Lead; proCrm: boolean; currency: string; locale: string; onOpen?: () => void; dragging?: boolean;
}) {
  const t = useTranslations("clients");
  const tf = useTranslations("crmPro.followUp");
  const days = daysSince(lead.stageChangedAt ?? lead.createdAt) ?? 0;
  const stale = days >= STALE_DAYS;
  const next = lead.nextFollowUpAt ? formatFollowUp(lead.nextFollowUpAt, locale, tf) : null;
  const due = lead.nextFollowUpAt ? daysFromToday(lead.nextFollowUpAt) <= 0 : false;
  const team = useTeam();
  const owner = lead.assignedTo ? team.find((person) => person.id === lead.assignedTo) : undefined;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={`block w-full rounded-[20px] bg-surface-raised p-4 text-left transition-[transform,box-shadow,background-color] duration-150 ${
        dragging ? "rotate-[2deg] scale-[1.03] shadow-float-lg" : "!rounded-b-none hover:bg-line"
      }`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0 text-[15px] leading-snug text-ink">{lead.name}</span>
        <ScoreNote score={lead.score} />
      </span>
      <span className="mt-1 block truncate text-xs text-ink-muted">{cityFromAddress(lead.address)}</span>
      {proCrm && lead.dealValue ? (
        <span className="mt-3 block font-display text-lg font-medium tabular-nums text-ink">{formatMoney(lead.dealValue, lead.dealCurrency || currency, locale)}</span>
      ) : null}
      <span className="mt-3 flex items-center justify-between gap-2 text-xs">
        <span className={`inline-flex items-center gap-1 ${due ? "text-warning" : "text-ink-faint"}`}>
          {next ? <><CalendarClock className="h-3 w-3" strokeWidth={1.75} aria-hidden />{next}</> : t("card.noNext")}
        </span>
        <span className="flex items-center gap-2">
          <span className={stale ? "text-caution" : "text-ink-faint"} title={t("card.inStageTitle")}>{t("card.inStage", { count: days })}</span>
          {owner && <span title={personLabel(owner)} aria-label={personLabel(owner)} className="flex h-5 w-5 items-center justify-center rounded-full bg-surface text-[10px] text-ink-muted">{personInitial(owner)}</span>}
        </span>
      </span>
    </button>
  );
}

function DraggableCard(props: { lead: Lead; proCrm: boolean; currency: string; locale: string; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: props.lead.id });
  return (
    <div ref={setNodeRef} className={`touch-manipulation rounded-[20px] bg-surface-raised ${isDragging ? "opacity-30" : ""}`}>
      <div {...listeners} {...attributes} className="outline-none"><Card {...props} /></div>
      <CreateQuoteButton leadId={props.lead.id} compact />
    </div>
  );
}

function Column({ status, leads, children, totals, proCrm, locale }: {
  status: Status; leads: Lead[]; children: React.ReactNode; totals: Record<string, number>; proCrm: boolean; locale: string;
}) {
  const t = useTranslations("crm");
  const tc = useTranslations("clients");
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <section
      ref={setNodeRef}
      aria-label={t(STATUS_LABEL_KEYS[status])}
      className={`flex w-[82vw] max-w-[320px] shrink-0 snap-start flex-col rounded-[26px] p-3 transition-colors duration-150 sm:w-auto sm:max-w-none ${
        isOver ? "bg-accent-soft" : status === "CERRADO" ? "bg-success-soft/40" : "bg-surface/60"
      }`}
    >
      <header className="px-2 pb-3 pt-1">
        <p className="flex items-center gap-2 text-sm text-ink">
          <span className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} aria-hidden />
          {t(STATUS_LABEL_KEYS[status])}
          <span className="tabular-nums text-ink-faint">{leads.length}</span>
        </p>
        {proCrm && <p className="mt-1 truncate text-xs tabular-nums text-ink-muted"><Money totals={totals} locale={locale} empty="" /></p>}
      </header>
      <div className="flex min-h-[120px] flex-1 flex-col gap-2">
        {leads.length === 0 && <p className="px-2 py-8 text-center text-xs text-ink-faint">{tc(`columnEmpty.${status}`)}</p>}
        {children}
      </div>
    </section>
  );
}

function LostZone({ active }: { active: boolean }) {
  const t = useTranslations("clients");
  const { setNodeRef, isOver } = useDroppable({ id: "PERDIDO" });
  return (
    <div
      ref={setNodeRef}
      className={`mt-3 flex h-16 items-center justify-center rounded-[22px] border border-dashed text-sm transition-all duration-200 ${
        active ? "opacity-100" : "pointer-events-none h-0 opacity-0"
      } ${isOver ? "border-danger bg-danger/10 text-danger" : "border-line text-ink-faint"}`}
    >
      {t("lostZone")}
    </div>
  );
}

/**
 * Clientes: interested people until they pay. A board you drag, with the money
 * at stake on top. Ganado celebrates and asks how much it was.
 */
export default function ClientsView() {
  const t = useTranslations("clients");
  const tl = useTranslations("crm");
  const locale = useLocale();
  const { currency } = useSidebar();
  const { leads, loading, error, templates, setTemplates, patchLead, markActivity, deleteLead, proCrm } = useLeads();
  const [view, setView] = useState<View>("board");
  const [dragId, setDragId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const [won, setWon] = useState<Lead | null>(null);
  const [wonValue, setWonValue] = useState("");
  const [prompt, setPrompt] = useState<UpgradeTrigger | null>(null);
  const valueRef = useRef<HTMLInputElement>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const columns = useMemo(() => {
    const map = Object.fromEntries(SALES_STATUSES.map((s) => [s, [] as Lead[]])) as Record<Status, Lead[]>;
    for (const lead of leads) {
      const status = normalizeStatus(lead.status);
      if (map[status]) map[status].push(lead);
    }
    for (const status of SALES_STATUSES) {
      map[status].sort((a, b) => new Date(b.stageChangedAt ?? b.createdAt).getTime() - new Date(a.stageChangedAt ?? a.createdAt).getTime());
    }
    return map;
  }, [leads]);

  const stats = useMemo(() => {
    const open = [...columns.INTERESADO, ...columns.PROPUESTA, ...columns.NEGOCIACION];
    const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
    const wonAll = columns.CERRADO;
    const wonMonth = wonAll.filter((lead) => new Date(lead.stageChangedAt ?? lead.createdAt) >= monthStart);
    const lost = leads.filter((lead) => normalizeStatus(lead.status) === "PERDIDO").length;
    const decided = wonAll.length + lost;
    return {
      openCount: open.length,
      atStake: sumByCurrency(open, currency),
      wonMonthCount: wonMonth.length,
      wonMonth: sumByCurrency(wonMonth, currency),
      closeRate: decided ? Math.round((wonAll.length / decided) * 100) : null,
      wonAll,
      wonTotal: sumByCurrency(wonAll, currency),
    };
  }, [columns, leads, currency]);

  useEffect(() => { if (won) window.setTimeout(() => valueRef.current?.focus(), 50); }, [won]);

  const moveTo = async (lead: Lead, status: Status) => {
    if (normalizeStatus(lead.status) === status) return;
    const err = await patchLead(lead.id, { status });
    if (err === "lead_cap") return setPrompt("lead_cap");
    if (!err && status === "CERRADO") {
      celebrate();
      setWonValue(lead.dealValue ? String(lead.dealValue) : "");
      setWon(lead);
      trackClient("deal_won", { pro: proCrm });
    }
  };

  const onDragStart = (event: DragStartEvent) => setDragId(String(event.active.id));
  const onDragEnd = (event: DragEndEvent) => {
    setDragId(null);
    const lead = leads.find((l) => l.id === event.active.id);
    const target = event.over?.id as Status | undefined;
    if (lead && target) moveTo(lead, target);
  };

  const saveWonValue = async () => {
    if (!won) return;
    const value = Number(wonValue.replace(",", "."));
    if (proCrm && wonValue.trim() && Number.isFinite(value) && value >= 0) {
      await patchLead(won.id, { dealValue: value, dealCurrency: won.dealCurrency || currency });
    }
    setWon(null);
  };

  const dragging = leads.find((lead) => lead.id === dragId) ?? null;
  const openLead = leads.find((lead) => lead.id === openId) ?? null;
  const hasAny = stats.openCount + stats.wonAll.length > 0;

  return (
    <div className="h-full overflow-y-auto">
      <main className="mx-auto w-full max-w-[1480px] px-4 pb-24 pt-8 sm:px-6 lg:px-10 lg:pt-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <h1 className="font-display text-[clamp(30px,3.4vw,42px)] font-medium leading-[1.08] tracking-[-0.025em] text-ink">{t("title")}</h1>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-muted">{t("subtitle")}</p>
          </div>
          <div role="radiogroup" aria-label={t("view")} className="flex rounded-full bg-surface p-1">
            {(["board", "won"] as View[]).map((item) => (
              <button key={item} type="button" role="radio" aria-checked={view === item} onClick={() => setView(item)} className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm transition-colors duration-150 ${view === item ? "bg-surface-raised text-ink" : "text-ink-muted hover:text-ink"}`}>
                {item === "board" ? <Columns3 className="h-4 w-4" strokeWidth={1.75} /> : <Trophy className="h-4 w-4" strokeWidth={1.75} />}
                {t(`views.${item}`)}
              </button>
            ))}
          </div>
        </header>

        <QuoteAcceptanceNotices celebrate={celebrate} />

        {/* Money at stake */}
        <dl className="mb-7 grid gap-3 sm:grid-cols-3">
          <div className="rounded-[24px] bg-surface p-5 shadow-panel ring-1 ring-line/55">
            <dt className="text-sm text-ink-muted">{proCrm ? t("stats.atStake") : t("stats.open")}</dt>
            <dd className="mt-1.5 truncate font-display text-[30px] font-medium leading-none tabular-nums text-ink">
              {proCrm ? <Money totals={stats.atStake} locale={locale} /> : stats.openCount}
            </dd>
            {proCrm ? <p className="mt-2 text-xs text-ink-faint">{t("stats.openCount", { count: stats.openCount })}</p> : (
              <button type="button" onClick={() => { setPrompt("deal_value"); trackClient("pro_feature_attempted", { feature: "pipeline_total", surface: "clients" }); }} className="mt-2 inline-flex items-center gap-1 text-xs text-accent-ink transition-colors duration-150 hover:text-ink">
                <Lock className="h-3 w-3" strokeWidth={1.75} />{t("stats.seeMoney")}
              </button>
            )}
          </div>
          <div className="rounded-[24px] bg-surface p-5 shadow-panel ring-1 ring-line/55">
            <dt className="text-sm text-ink-muted">{t("stats.wonMonth")}</dt>
            <dd className="mt-1.5 truncate font-display text-[30px] font-medium leading-none tabular-nums text-ink">
              {proCrm ? <Money totals={stats.wonMonth} locale={locale} empty="0" /> : stats.wonMonthCount}
            </dd>
            {proCrm && <p className="mt-2 text-xs text-ink-faint">{t("stats.wonCount", { count: stats.wonMonthCount })}</p>}
          </div>
          <div className="rounded-[24px] bg-surface p-5 shadow-panel ring-1 ring-line/55">
            <dt className="text-sm text-ink-muted">{t("stats.closeRate")}</dt>
            <dd className="mt-1.5 font-display text-[30px] font-medium leading-none tabular-nums text-ink">{stats.closeRate === null ? "–" : `${stats.closeRate} %`}</dd>
            <p className="mt-2 text-xs text-ink-faint">{t("stats.closeRateHint")}</p>
          </div>
        </dl>

        {prompt && <UpgradePrompt trigger={prompt} onDismiss={() => setPrompt(null)} className="mb-6 max-w-2xl" />}

        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4" aria-busy="true">{SALES_STATUSES.map((s) => <div key={s} className="h-[320px] animate-pulse rounded-[26px] bg-surface" />)}</div>
        ) : error ? (
          <p className="rounded-[28px] bg-surface p-8 text-center text-[15px] text-ink-muted">{t("loadError")}</p>
        ) : !hasAny ? (
          <EmptyState
            title={t("empty.title")}
            body={t("empty.body")}
            action={<Link href="/crm" className="inline-flex h-12 items-center rounded-full bg-accent px-6 text-[15px] font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">{t("empty.cta")}</Link>}
          />
        ) : view === "board" ? (
          <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setDragId(null)}>
            <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 2xl:grid-cols-4">
              {SALES_STATUSES.map((status) => (
                <Column key={status} status={status} leads={columns[status]} totals={sumByCurrency(columns[status], currency)} proCrm={proCrm} locale={locale}>
                  {columns[status].map((lead) => (
                    <DraggableCard key={lead.id} lead={lead} proCrm={proCrm} currency={currency} locale={locale} onOpen={() => setOpenId(lead.id)} />
                  ))}
                </Column>
              ))}
            </div>
            <LostZone active={Boolean(dragging)} />
            <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}>
              {dragging ? <Card lead={dragging} proCrm={proCrm} currency={currency} locale={locale} dragging /> : null}
            </DragOverlay>
            <p className="mt-4 text-center text-xs text-ink-faint">{t("dragHint")}</p>
          </DndContext>
        ) : (
          <section aria-label={t("views.won")}>
            {stats.wonAll.length === 0 ? (
              <p className="rounded-[28px] bg-surface p-10 text-center text-[15px] text-ink-muted">{t("wonEmpty")}</p>
            ) : (
              <>
                {proCrm && <p className="mb-3 text-sm text-ink-muted">{t("wonTotal")} <span className="tabular-nums text-ink"><Money totals={stats.wonTotal} locale={locale} /></span></p>}
                <ul className="space-y-1.5">
                  {stats.wonAll.map((lead) => (
                    <li key={lead.id}>
                      <button type="button" onClick={() => setOpenId(lead.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-[20px] bg-surface px-5 py-3.5 text-left transition-colors duration-150 hover:bg-surface-raised sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto]">
                        <span className="min-w-0">
                          <span className="block truncate text-[15px] text-ink">{lead.name}</span>
                          <span className="mt-0.5 block truncate text-[13px] text-ink-muted">{cityFromAddress(lead.address)}</span>
                        </span>
                        <span className="hidden text-sm text-ink-faint sm:block">{new Date(lead.stageChangedAt ?? lead.createdAt).toLocaleDateString(locale === "en" ? "en-US" : "es-ES", { day: "numeric", month: "short", year: "numeric" })}</span>
                        <span className="text-[15px] tabular-nums text-ink">{proCrm && lead.dealValue ? formatMoney(lead.dealValue, lead.dealCurrency || currency, locale) : ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}
      </main>

      {/* Won: celebrate, then ask how much */}
      {won && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center p-3 sm:items-center">
          <button type="button" aria-label={t("won.skip")} onClick={() => setWon(null)} className="absolute inset-0 bg-black/50" />
          <form
            onSubmit={(event) => { event.preventDefault(); saveWonValue(); }}
            role="dialog"
            aria-modal="true"
            aria-label={t("won.title")}
            className="relative w-full max-w-md animate-rise-in rounded-[28px] bg-surface p-7 text-center shadow-float"
          >
            <Trophy className="mx-auto h-10 w-10 text-warning" strokeWidth={1.5} aria-hidden />
            <h2 className="mt-3 font-display text-2xl font-medium text-ink">{t("won.title")}</h2>
            <p className="mt-1 text-[15px] text-ink-muted">{t("won.body", { name: won.name })}</p>
            {proCrm ? (
              <>
                <label htmlFor="won-value" className="mt-6 block text-sm text-ink-muted">{t("won.valueLabel")}</label>
                <div className="mt-2 flex items-center gap-2">
                  <input ref={valueRef} id="won-value" inputMode="decimal" value={wonValue} onChange={(e) => setWonValue(e.target.value.replace(/[^0-9.,]/g, ""))} placeholder="450" className="h-12 min-w-0 flex-1 rounded-full bg-canvas px-5 text-center font-display text-xl tabular-nums text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent" />
                  <span className="text-sm text-ink-muted">{won.dealCurrency || currency}</span>
                </div>
                <button type="submit" className="mt-5 h-12 w-full rounded-full bg-accent text-[15px] font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">{t("won.save")}</button>
              </>
            ) : (
              <button type="submit" className="mt-6 h-12 w-full rounded-full bg-accent text-[15px] font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">{t("won.done")}</button>
            )}
            <button type="button" onClick={() => setWon(null)} className="mt-2 text-sm text-ink-faint transition-colors duration-150 hover:text-ink">{t("won.skip")}</button>
          </form>
        </div>
      )}

      <LeadDrawer
        lead={openLead}
        proCrm={proCrm}
        currency={currency}
        templates={templates}
        onClose={() => setOpenId(null)}
        onPatch={async (id, patch) => {
          const lead = leads.find((l) => l.id === id);
          const err = await patchLead(id, patch);
          if (!err && patch.status === "CERRADO" && lead && normalizeStatus(lead.status) !== "CERRADO") { celebrate(); setOpenId(null); setWon({ ...lead, status: "CERRADO" }); }
          return err;
        }}
        onDelete={deleteLead}
        onManageTemplates={() => setShowTemplates(true)}
        onActivityLogged={markActivity}
        closeLabel={tl("closeDetails")}
      />
      {showTemplates && <TemplatesDialog templates={templates} onChange={setTemplates} onClose={() => setShowTemplates(false)} />}
    </div>
  );
}

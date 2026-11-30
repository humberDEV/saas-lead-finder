"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { ArrowRight, Copy, MessageCircle, Phone, SkipForward, X } from "lucide-react";
import NoteGauge from "@/components/NoteGauge";
import { toNote } from "@/lib/score";
import { followUpInDays } from "./FollowUpPicker";
import { CallScriptView } from "./CallScriptView";
import { useMessages } from "@/hooks/useMessages";
import { UpgradePrompt } from "./UpgradePrompt";
import { fillTemplate, touchLead, trackClient, type Lead, type MessageTemplate, type Status } from "./crm-constants";
import type { LeadPatch } from "./CrmLeadDetail";

type Outcome = "no_answer" | "callback" | "interested" | "won" | "not_interested";

const OUTCOMES: { key: Outcome; shortcut: string; pro: boolean }[] = [
  { key: "no_answer", shortcut: "1", pro: false },
  { key: "callback", shortcut: "2", pro: true },
  { key: "interested", shortcut: "3", pro: false },
  { key: "won", shortcut: "4", pro: false },
  { key: "not_interested", shortcut: "5", pro: false },
];

/**
 * Focus mode for a calling block: one business at a time, contact in one click,
 * log the outcome with a key and move on. Pro also logs each touch and books
 * the next follow-up; Go changes the stage only.
 */
export function CallSession({
  queue, proCrm, templates, onPatch, onActivityLogged, onClose,
}: {
  queue: Lead[];
  proCrm: boolean;
  templates: MessageTemplate[];
  onPatch: (id: string, patch: LeadPatch) => Promise<string | null>;
  onActivityLogged: (leadId: string, at: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("crmPro.call");
  const tc = useTranslations("crm");
  const [order] = useState(() => queue.map((lead) => lead.id));
  const byId = useMemo(() => new Map(queue.map((lead) => [lead.id, lead])), [queue]);
  const [index, setIndex] = useState(0);
  const [tally, setTally] = useState<Record<Outcome | "skipped", number>>({ no_answer: 0, callback: 0, interested: 0, won: 0, not_interested: 0, skipped: 0 });
  const [prompt, setPrompt] = useState(false);
  const [capHit, setCapHit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const startedAt = useRef(Date.now());

  const lead = index < order.length ? byId.get(order[index]) ?? null : null;
  const done = index >= order.length;
  const template = templates[0];
  const { whatsappFor, scriptFor } = useMessages();
  const [showScript, setShowScript] = useState(true);
  const message = lead ? (template ? fillTemplate(template.body, lead) : whatsappFor(lead)) : "";
  const cleanPhone = lead?.phone?.replace(/[^0-9+]/g, "") ?? "";
  const handled = Object.values(tally).reduce((sum, n) => sum + n, 0) - tally.skipped;

  useEffect(() => {
    trackClient("call_session_started", { size: order.length, pro: proCrm });
    dialogRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [order.length, proCrm]);

  const finish = useCallback(() => {
    trackClient("call_session_finished", { handled, size: order.length, minutes: Math.round((Date.now() - startedAt.current) / 60000), ...tally });
    onClose();
  }, [handled, onClose, order.length, tally]);

  const log = useCallback(async (type: string, body?: string) => {
    if (!lead) return;
    if (!proCrm || type === "whatsapp") { if (type === "call" || type === "whatsapp") touchLead(lead.id, type as "call" | "whatsapp"); return; }
    try {
      const response = await fetch(`/api/leads/${lead.id}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, body }),
      });
      if (response.ok) {
        const activity = await response.json();
        onActivityLogged(lead.id, activity.createdAt);
      }
    } catch {
      /* never block the session on logging */
    }
  }, [lead, onActivityLogged, proCrm]);

  const next = () => { setPrompt(false); setCapHit(false); setCopied(false); setIndex((i) => i + 1); };

  const record = useCallback(async (outcome: Outcome) => {
    if (!lead || busy) return;
    const meta = OUTCOMES.find((item) => item.key === outcome)!;
    if (meta.pro && !proCrm) {
      setPrompt(true);
      trackClient("pro_feature_attempted", { feature: "call_outcome", outcome, surface: "call_session" });
      return;
    }
    setBusy(true);
    const statusFor: Partial<Record<Outcome, Status>> = { interested: "INTERESADO", won: "CERRADO", not_interested: "DESCARTADO", no_answer: "CONTACTADO", callback: "CONTACTADO" };
    const patch: LeadPatch = {};
    const target = statusFor[outcome];
    // "No answer" on a fresh lead moves it to contacted; never downgrade a later stage.
    if (target && !(target === "CONTACTADO" && lead.status !== "PENDIENTE")) patch.status = target;
    if (proCrm && outcome === "no_answer") patch.nextFollowUpAt = followUpInDays(1);
    if (proCrm && outcome === "callback") patch.nextFollowUpAt = followUpInDays(3);
    if (proCrm && outcome === "interested") patch.nextFollowUpAt = followUpInDays(2);
    const error = Object.keys(patch).length ? await onPatch(lead.id, patch) : null;
    setBusy(false);
    if (error === "lead_cap") { setCapHit(true); return; }
    log("call", t(`outcomes.${outcome}`));
    setTally((current) => ({ ...current, [outcome]: current[outcome] + 1 }));
    next();
  }, [busy, lead, log, onPatch, proCrm, t]);

  const skip = () => { setTally((current) => ({ ...current, skipped: current.skipped + 1 })); next(); };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
      if (event.key === "Escape") { event.preventDefault(); finish(); return; }
      if (done) return;
      const outcome = OUTCOMES.find((item) => item.shortcut === event.key);
      if (outcome) { event.preventDefault(); record(outcome.key); }
      if (event.key === "ArrowRight" || event.key.toLowerCase() === "s") { event.preventDefault(); skip(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const copy = async () => {
    await navigator.clipboard.writeText(message);
    setCopied(true);
  };

  const body = (
    <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("title")} className="huntly-portal fixed inset-0 z-[80] flex flex-col overflow-y-auto outline-none">
      <header className="flex items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-4">
          <p className="text-sm font-medium text-ink">{t("title")}</p>
          {!done && <p className="text-sm tabular-nums text-ink-faint">{t("progress", { current: index + 1, total: order.length })}</p>}
        </div>
        <button type="button" onClick={finish} className="inline-flex h-10 items-center gap-2 rounded-full bg-surface-raised px-4 text-sm text-ink transition-colors duration-150 hover:bg-line">
          <X className="h-4 w-4" strokeWidth={1.75} />{t("exit")}
        </button>
      </header>
      <div className="mx-5 flex gap-1 sm:mx-8" aria-hidden>
        {order.map((id, i) => <span key={id} className={`h-1 flex-1 rounded-full transition-colors duration-200 ${i < index ? "bg-accent" : i === index ? "bg-ink-faint" : "bg-line"}`} />)}
      </div>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-5 py-10 sm:px-8">
        {done || !lead ? (
          <section className="animate-rise-in text-center">
            <h2 className="font-display text-[clamp(32px,5vw,52px)] font-medium leading-tight text-ink">{t("doneTitle")}</h2>
            <p className="mt-3 text-[17px] text-ink-muted">{t("doneBody", { count: handled })}</p>
            <dl className="mx-auto mt-10 grid max-w-xl grid-cols-2 gap-6 sm:grid-cols-4">
              {(["interested", "won", "callback", "not_interested"] as Outcome[]).map((key) => (
                <div key={key}>
                  <dt className="text-sm text-ink-muted">{t(`outcomes.${key}`)}</dt>
                  <dd className="mt-1 font-display text-[34px] font-medium tabular-nums text-ink">{tally[key]}</dd>
                </div>
              ))}
            </dl>
            <button type="button" onClick={finish} className="mt-12 inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 text-[15px] font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">
              {t("backToPortfolio")}<ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </section>
        ) : (
          <section key={lead.id} className="animate-rise-in">
            <div className="flex items-start justify-between gap-6">
              <div className="min-w-0">
                <h2 className="font-display text-[clamp(30px,5vw,54px)] font-medium leading-[1.05] text-ink">{lead.name}</h2>
                <p className="mt-3 text-[17px] leading-relaxed text-ink-muted">{lead.address}</p>
                {lead.scoreLabel && <p className="mt-2 text-sm text-accent-ink">{lead.scoreLabel}{lead.rating > 0 ? ` · ${lead.rating.toFixed(1)} (${lead.reviewCount})` : ""}</p>}
              </div>
              <NoteGauge note={toNote(lead.score)} size={84} label={t("note")} className="hidden sm:inline-flex" />
            </div>

            <p className="mt-8 font-display text-[clamp(26px,4vw,40px)] font-medium tabular-nums tracking-tight text-ink">{lead.phone ?? t("noPhone")}</p>

            <div className="mt-6 flex flex-wrap gap-3">
              {lead.phone && (
                <a href={`tel:${cleanPhone}`} className="inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 text-[15px] font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">
                  <Phone className="h-4 w-4" strokeWidth={1.75} />{tc("call")}
                </a>
              )}
              {lead.phone && lead.hasWhatsapp && (
                <a href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" onClick={() => log("whatsapp")} className="inline-flex h-12 items-center gap-2 rounded-full bg-surface-raised px-6 text-[15px] text-ink transition-colors duration-150 hover:bg-line">
                  <MessageCircle className="h-4 w-4" strokeWidth={1.75} />{tc("whatsapp")}
                </a>
              )}
              <button type="button" onClick={copy} className="inline-flex h-12 items-center gap-2 rounded-full px-4 text-[15px] text-ink-muted transition-colors duration-150 hover:text-ink">
                <Copy className="h-4 w-4" strokeWidth={1.75} />{copied ? tc("messageCopied") : tc("copyMessage")}
              </button>
            </div>

            {lead.notes && <p className="mt-6 rounded-[20px] bg-surface p-4 text-[15px] leading-relaxed text-ink-muted">{lead.notes}</p>}

            <div className="mt-6">
              <button type="button" onClick={() => setShowScript((v) => !v)} aria-expanded={showScript} className="text-sm text-accent-ink transition-colors duration-150 hover:text-ink">
                {showScript ? t("hideScript") : t("showScript")}
              </button>
              {showScript && <CallScriptView script={scriptFor(lead)} compact className="mt-3" />}
            </div>

            <div className="mt-10">
              <p className="mb-3 text-sm text-ink-muted">{t("howWasIt")}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {OUTCOMES.map((outcome) => (
                  <button
                    key={outcome.key}
                    type="button"
                    disabled={busy}
                    onClick={() => record(outcome.key)}
                    className="group flex min-h-[64px] flex-col items-start justify-between rounded-[20px] bg-surface p-3.5 text-left shadow-panel ring-1 ring-line/55 transition-[background-color,transform] duration-150 hover:-translate-y-0.5 hover:bg-surface-raised disabled:opacity-60"
                  >
                    <span className="text-sm text-ink">{t(`outcomes.${outcome.key}`)}</span>
                    <span className="mt-2 flex w-full items-center justify-between text-xs text-ink-faint">
                      <kbd className="font-mono">{outcome.shortcut}</kbd>
                      {outcome.pro && !proCrm && <span>{t("pro")}</span>}
                      {proCrm && outcome.key !== "won" && outcome.key !== "not_interested" && <span>{t(`books.${outcome.key}`)}</span>}
                    </span>
                  </button>
                ))}
              </div>
              {prompt && <UpgradePrompt trigger="call_outcome" onDismiss={() => setPrompt(false)} className="mt-4" />}
              {capHit && <UpgradePrompt trigger="lead_cap" onDismiss={() => setCapHit(false)} className="mt-4" />}
              <button type="button" onClick={skip} className="mt-5 inline-flex items-center gap-2 text-sm text-ink-faint transition-colors duration-150 hover:text-ink">
                <SkipForward className="h-4 w-4" strokeWidth={1.75} />{t("skip")}
                <kbd className="font-mono text-xs">S</kbd>
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );

  return typeof document === "undefined" ? null : createPortal(body, document.body);
}

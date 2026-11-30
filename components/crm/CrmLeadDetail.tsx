"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowUpRight, CalendarClock, Check, Copy, Globe2, Lock, Mail, MapPin, MessageCircle,
  NotebookPen, Phone, Star, Trash2, Users, X,
} from "lucide-react";
import NoteGauge from "@/components/NoteGauge";
import { toNote } from "@/lib/score";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { CreateQuoteButton } from "@/components/quotes/CreateQuoteButton";
import { FollowUpPicker } from "./FollowUpPicker";
import { CallScriptView } from "./CallScriptView";
import { useMessages } from "@/hooks/useMessages";
import { useTeam, personLabel } from "@/hooks/useTeam";
import { UpgradePrompt, type UpgradeTrigger } from "./UpgradePrompt";
import {
  fillTemplate, isProspect, normalizeStatus, PROSPECT_STATUSES, SALES_STATUSES, STATUS_LABEL_KEYS, touchLead, trackClient,
  type Activity, type Lead, type MessageTemplate, type Status,
} from "./crm-constants";

export type LeadPatch = {
  status?: Status;
  notes?: string;
  nextFollowUpAt?: string | null;
  dealValue?: number | null;
  dealCurrency?: string;
  assignedTo?: string | null;
};

interface Props {
  lead: Lead;
  proCrm: boolean;
  currency: string;
  templates: MessageTemplate[];
  onClose: () => void;
  /** Resolves to an error code ("lead_cap", "pro_required"…) or null. */
  onPatch: (id: string, patch: LeadPatch) => Promise<string | null>;
  onDelete: (id: string) => void;
  onManageTemplates: () => void;
  onActivityLogged: (leadId: string, at: string) => void;
}

const LOG_TYPES = [
  { type: "call", Icon: Phone },
  { type: "whatsapp", Icon: MessageCircle },
  { type: "email", Icon: Mail },
  { type: "meeting", Icon: Users },
  { type: "note", Icon: NotebookPen },
] as const;

function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="text-sm font-medium text-ink">{children}</h3>
      {aside}
    </div>
  );
}

function ProTag() {
  const t = useTranslations("crmPro");
  return <span className="inline-flex items-center gap-1 text-xs text-ink-faint"><Lock className="h-3 w-3" strokeWidth={1.75} aria-hidden />{t("proTag")}</span>;
}

export function CrmLeadDetail({
  lead, proCrm, currency, templates, onClose, onPatch, onDelete, onManageTemplates,
  onActivityLogged,
}: Props) {
  const t = useTranslations("crm");
  const tp = useTranslations("crmPro");
  const tt = useTranslations("team");
  const team = useTeam();
  const locale = useLocale();
  const [note, setNote] = useState(lead.notes ?? "");
  const [copied, setCopied] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [prompt, setPrompt] = useState<UpgradeTrigger | null>(null);
  const { messagesFor, scriptFor } = useMessages();
  const generated = messagesFor(lead);
  const [templateId, setTemplateId] = useState<string>(normalizeStatus(lead.status) === "CONTACTADO" || lead.lastActivityAt ? "followUp" : "first");
  const [showScript, setShowScript] = useState(false);
  const [valueDraft, setValueDraft] = useState(lead.dealValue != null ? String(lead.dealValue) : "");
  const [activities, setActivities] = useState<Activity[] | null>(null);
  const [logType, setLogType] = useState<string | null>(null);
  const [logBody, setLogBody] = useState("");
  const [capError, setCapError] = useState(false);

  const status = normalizeStatus(lead.status);
  const cleanPhone = lead.phone?.replace(/[^0-9+]/g, "") ?? "";
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lead.name} ${lead.address}`)}`;
  const template = templates.find((item) => item.id === templateId);
  const message = template ? fillTemplate(template.body, lead) : templateId === "followUp" ? generated.whatsappFollowUp : generated.whatsappFirst;
  const dealCurrency = lead.dealCurrency || currency;

  const locked = useCallback((trigger: UpgradeTrigger, feature: string) => {
    setPrompt(trigger);
    trackClient("pro_feature_attempted", { feature, surface: "lead_detail" });
  }, []);

  useEffect(() => {
    if (!proCrm) return;
    const controller = new AbortController();
    fetch(`/api/leads/${lead.id}/activities`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : []))
      .then((data) => setActivities(Array.isArray(data) ? data : []))
      .catch(() => {});
    return () => controller.abort();
  }, [lead.id, proCrm]);

  useEffect(() => {
    if (!confirmDelete) return;
    const timeout = window.setTimeout(() => setConfirmDelete(false), 3000);
    return () => window.clearTimeout(timeout);
  }, [confirmDelete]);

  const logActivity = async (type: string, body?: string) => {
    if (!proCrm) return;
    try {
      const response = await fetch(`/api/leads/${lead.id}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, body }),
      });
      if (!response.ok) return;
      const activity: Activity = await response.json();
      setActivities((current) => [activity, ...(current ?? [])]);
      onActivityLogged(lead.id, activity.createdAt);
    } catch {
      /* silent: logging never blocks contacting */
    }
  };

  const setStatus = async (next: Status) => {
    setCapError(false);
    const error = await onPatch(lead.id, { status: next });
    if (error === "lead_cap") {
      setCapError(true);
      setPrompt("lead_cap");
      return;
    }
    if (proCrm) {
      setActivities((current) => [
        { id: `local-${Date.now()}`, leadId: lead.id, type: "status", body: `${lead.status}→${next}`, createdAt: new Date().toISOString() },
        ...(current ?? []),
      ]);
    }
  };

  const copyMessage = async () => {
    await navigator.clipboard.writeText(message);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const saveNote = () => {
    onPatch(lead.id, { notes: note.trim() });
    setNoteSaved(true);
    window.setTimeout(() => setNoteSaved(false), 1400);
  };

  const saveValue = () => {
    if (!proCrm) return;
    const parsed = valueDraft.trim() === "" ? null : Number(valueDraft.replace(",", "."));
    if (parsed !== null && (!Number.isFinite(parsed) || parsed < 0)) return;
    if (parsed === (lead.dealValue ?? null)) return;
    onPatch(lead.id, { dealValue: parsed, dealCurrency });
  };

  const activityLabel = (activity: Activity) => {
    if (activity.type === "status") {
      const next = activity.body?.split("→")[1];
      return tp("activity.movedTo", { status: next ? t(STATUS_LABEL_KEYS[normalizeStatus(next)]) : "" });
    }
    return tp(`activity.types.${activity.type}`);
  };

  const when = (iso: string) => new Date(iso).toLocaleString(locale === "en" ? "en-US" : "es-ES", {
    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  });

  const promptFor = (trigger: UpgradeTrigger) => prompt === trigger && (
    <UpgradePrompt trigger={trigger} onDismiss={() => setPrompt(null)} className="mt-4" />
  );

  return (
    <aside className="huntly-portal flex h-full flex-col overflow-hidden bg-surface" aria-label={t("leadDetails")}>
      <div className="flex items-start gap-4 px-6 pb-5 pt-6">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-medium leading-snug text-ink">{lead.name}</h2>
          <p className="mt-1 flex items-start gap-1.5 text-sm text-ink-muted"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden /><span>{lead.address}</span></p>
          {lead.scoreLabel && <p className="mt-2 text-xs text-accent-ink">{lead.scoreLabel}</p>}
        </div>
        <NoteGauge note={toNote(lead.score)} size={56} label={tp("note")} />
        <button type="button" onClick={onClose} aria-label={t("closeDetails")} className="-mr-2 -mt-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-surface-raised hover:text-ink">
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-7 overflow-y-auto px-6 pb-8">
        {team.length > 0 && (
          <section>
            <label htmlFor={`lead-owner-${lead.id}`} className="text-sm font-medium text-ink">{tt("assignedTo")}</label>
            <select
              id={`lead-owner-${lead.id}`}
              value={lead.assignedTo ?? ""}
              onChange={(event) => onPatch(lead.id, { assignedTo: event.target.value || null })}
              className="mt-3 h-11 w-full rounded-full bg-canvas px-5 text-[15px] text-ink focus:outline focus:outline-2 focus:outline-accent"
            >
              <option value="">{tt("nobody")}</option>
              {team.map((person) => <option key={person.id} value={person.id}>{personLabel(person)}</option>)}
            </select>
          </section>
        )}

        {/* Stage: Guardados (to call) or Clientes (interested → won) */}
        <section>
          <SectionTitle aside={<span className="text-xs text-ink-faint">{isProspect(status) || status === "DESCARTADO" ? tp("stageGroup.saved") : tp("stageGroup.clients")}</span>}>{t("stage")}</SectionTitle>
          {isProspect(status) || status === "DESCARTADO" ? (
            <div className="flex flex-wrap items-center gap-2">
              <div role="radiogroup" aria-label={t("stage")} className="grid flex-1 grid-cols-2 gap-1 rounded-[18px] bg-canvas p-1">
                {PROSPECT_STATUSES.map((item) => (
                  <button key={item} type="button" role="radio" aria-checked={status === item} onClick={() => status !== item && setStatus(item)} className={`h-9 rounded-[14px] px-2 text-[13px] transition-colors duration-150 ${status === item ? "bg-surface-raised font-medium text-ink shadow-soft" : "text-ink-muted hover:text-ink"}`}>
                    {t(STATUS_LABEL_KEYS[item])}
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setStatus("INTERESADO")} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">
                {tp("toClients")}<ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          ) : (
            <>
              <div role="radiogroup" aria-label={t("stage")} className="grid grid-cols-2 gap-1 rounded-[18px] bg-canvas p-1 sm:grid-cols-4">
                {SALES_STATUSES.map((item) => (
                  <button key={item} type="button" role="radio" aria-checked={status === item} onClick={() => status !== item && setStatus(item)} className={`h-9 rounded-[14px] px-2 text-[13px] transition-colors duration-150 ${status === item ? "bg-surface-raised font-medium text-ink shadow-soft" : "text-ink-muted hover:text-ink"}`}>
                    {t(STATUS_LABEL_KEYS[item])}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {status !== "PERDIDO" && <button type="button" onClick={() => setStatus("PERDIDO")} className="text-ink-muted transition-colors duration-150 hover:text-danger">{tp("markLost")}</button>}
                {status === "PERDIDO" && <span className="text-danger">{t(STATUS_LABEL_KEYS.PERDIDO)}</span>}
                <button type="button" onClick={() => setStatus("CONTACTADO")} className="text-ink-muted transition-colors duration-150 hover:text-ink">{tp("backToSaved")}</button>
              </div>
            </>
          )}
          {capError && promptFor("lead_cap")}
        </section>

        <CreateQuoteButton key={lead.id} leadId={lead.id} />

        {/* Contact */}
        <section>
          <div className="grid grid-cols-3 gap-2">
            {lead.phone && lead.hasWhatsapp ? (
              <a href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" onClick={() => { touchLead(lead.id, "whatsapp"); if (proCrm) setActivities((c) => [{ id: `local-wa-${Date.now()}`, leadId: lead.id, type: "whatsapp", body: null, createdAt: new Date().toISOString() }, ...(c ?? [])]); }} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-accent px-3 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover"><MessageCircle className="h-4 w-4" strokeWidth={1.75} />{t("whatsapp")}</a>
            ) : <span />}
            {lead.phone ? (
              <a href={`tel:${cleanPhone}`} onClick={() => { touchLead(lead.id, "call"); if (proCrm) setActivities((c) => [{ id: `local-call-${Date.now()}`, leadId: lead.id, type: "call", body: null, createdAt: new Date().toISOString() }, ...(c ?? [])]); }} className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-surface-raised px-3 text-sm text-ink transition-colors duration-150 hover:bg-line"><Phone className="h-4 w-4" strokeWidth={1.75} />{t("call")}</a>
            ) : <span />}
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-surface-raised px-3 text-sm text-ink transition-colors duration-150 hover:bg-line"><ArrowUpRight className="h-4 w-4" strokeWidth={1.75} />{t("openMaps")}</a>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-ink-muted">
            {lead.phone && <span className="tabular-nums">{lead.phone}</span>}
            {lead.rating > 0 && <span className="inline-flex items-center gap-1 tabular-nums"><Star className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />{lead.rating.toFixed(1)} · {lead.reviewCount}</span>}
            <span className="inline-flex items-center gap-1"><Globe2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />{lead.hasWebsite ? lead.website || t("hasWeb") : tp("noWebsite")}</span>
          </div>
        </section>

        {/* Next step */}
        <section>
          <SectionTitle aside={!proCrm && <ProTag />}><span className="inline-flex items-center gap-2"><CalendarClock className="h-4 w-4 text-ink-faint" strokeWidth={1.75} aria-hidden />{tp("followUp.title")}</span></SectionTitle>
          <FollowUpPicker
            idPrefix={lead.id}
            value={lead.nextFollowUpAt}
            locked={!proCrm}
            onLocked={() => locked("follow_up", "follow_up")}
            onChange={(iso) => onPatch(lead.id, { nextFollowUpAt: iso })}
          />
          {promptFor("follow_up")}
        </section>

        {/* Deal value */}
        <section>
          <SectionTitle aside={!proCrm && <ProTag />}>{tp("value.title")}</SectionTitle>
          <div className="flex gap-2" onClick={() => !proCrm && locked("deal_value", "deal_value")}>
            <label className="sr-only" htmlFor={`lead-value-${lead.id}`}>{tp("value.title")}</label>
            <input
              id={`lead-value-${lead.id}`}
              inputMode="decimal"
              readOnly={!proCrm}
              value={valueDraft}
              onChange={(event) => setValueDraft(event.target.value.replace(/[^0-9.,]/g, ""))}
              onBlur={saveValue}
              onKeyDown={(event) => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }}
              placeholder={tp("value.placeholder")}
              className="h-11 min-w-0 flex-1 rounded-full bg-canvas px-5 text-[15px] tabular-nums text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent"
            />
            <label className="sr-only" htmlFor={`lead-currency-${lead.id}`}>{tp("value.currency")}</label>
            <select
              id={`lead-currency-${lead.id}`}
              value={dealCurrency}
              disabled={!proCrm}
              onChange={(event) => onPatch(lead.id, { dealCurrency: event.target.value, dealValue: lead.dealValue ?? null })}
              className="h-11 rounded-full bg-canvas px-4 text-sm text-ink focus:outline focus:outline-2 focus:outline-accent disabled:opacity-60"
            >
              {SUPPORTED_CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
            </select>
          </div>
          {proCrm && <p className="mt-2 text-xs text-ink-faint">{tp("value.hint")}</p>}
          {promptFor("deal_value")}
        </section>

        {/* Message */}
        <section>
          <SectionTitle aside={<button type="button" onClick={copyMessage} className="inline-flex items-center gap-1.5 text-sm text-accent-ink transition-colors duration-150 hover:text-ink"><Copy className="h-3.5 w-3.5" strokeWidth={1.75} />{copied ? t("messageCopied") : t("copyMessage")}</button>}>
            {t("openingMessage")}
          </SectionTitle>
          <div className="mb-3 flex flex-wrap gap-2">
            {(["first", "followUp"] as const).map((id) => (
              <button key={id} type="button" onClick={() => setTemplateId(id)} aria-pressed={templateId === id} className={`inline-flex h-8 items-center rounded-full px-3.5 text-[13px] transition-colors duration-150 ${templateId === id ? "bg-ink text-canvas" : "bg-surface-raised text-ink-muted hover:text-ink"}`}>{tp(`templates.${id}`)}</button>
            ))}
            {proCrm && templates.map((item) => (
              <button key={item.id} type="button" onClick={() => setTemplateId(item.id)} aria-pressed={templateId === item.id} className={`inline-flex h-8 max-w-[12rem] items-center truncate rounded-full px-3.5 text-[13px] transition-colors duration-150 ${templateId === item.id ? "bg-ink text-canvas" : "bg-surface-raised text-ink-muted hover:text-ink"}`}>{item.name}</button>
            ))}
            <button type="button" onClick={() => (proCrm ? onManageTemplates() : locked("templates", "templates"))} className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] text-ink-faint transition-colors duration-150 hover:text-ink">
              {!proCrm && <Lock className="h-3 w-3" strokeWidth={1.75} aria-hidden />}
              {proCrm ? tp("templates.manage") : tp("templates.locked")}
            </button>
          </div>
          <p className="whitespace-pre-line rounded-[20px] bg-canvas p-4 text-[15px] leading-relaxed text-ink">{message}</p>
          {promptFor("templates")}
        </section>

        {/* Call script */}
        <section>
          <button type="button" onClick={() => setShowScript((v) => !v)} aria-expanded={showScript} className="flex w-full items-center justify-between gap-3 text-left">
            <h3 className="text-sm font-medium text-ink">{tp("script.title")}</h3>
            <span className="text-sm text-accent-ink">{showScript ? tp("script.hide") : tp("script.show")}</span>
          </button>
          {showScript && <CallScriptView script={scriptFor(lead)} className="mt-3" />}
        </section>

        {/* Activity */}
        <section>
          <SectionTitle aside={!proCrm && <ProTag />}>{tp("activity.title")}</SectionTitle>
          <div className="flex flex-wrap gap-2">
            {LOG_TYPES.map(({ type, Icon }) => (
              <button
                key={type}
                type="button"
                aria-pressed={logType === type}
                onClick={() => (proCrm ? setLogType(logType === type ? null : type) : locked("activity", "activity"))}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] transition-colors duration-150 ${logType === type ? "bg-ink text-canvas" : "bg-surface-raised text-ink hover:bg-line"}`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />{tp(`activity.types.${type}`)}
              </button>
            ))}
          </div>
          {proCrm && logType && (
            <form
              className="mt-3 flex gap-2"
              onSubmit={(event) => { event.preventDefault(); logActivity(logType, logBody); setLogBody(""); setLogType(null); }}
            >
              <label className="sr-only" htmlFor={`log-body-${lead.id}`}>{tp("activity.detail")}</label>
              <input id={`log-body-${lead.id}`} autoFocus value={logBody} onChange={(event) => setLogBody(event.target.value)} placeholder={tp("activity.detail")} className="h-10 min-w-0 flex-1 rounded-full bg-canvas px-4 text-sm text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent" />
              <button type="submit" className="h-10 rounded-full bg-accent px-4 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover">{tp("activity.save")}</button>
            </form>
          )}
          {promptFor("activity")}
          {proCrm && (
            activities === null ? <p className="mt-4 text-sm text-ink-faint">{t("loading")}</p> :
            activities.length === 0 ? <p className="mt-4 text-sm text-ink-faint">{tp("activity.empty")}</p> : (
              <ol className="mt-4 space-y-3">
                {activities.slice(0, 12).map((activity) => (
                  <li key={activity.id} className="flex gap-3">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${activity.type === "status" ? "bg-line" : "bg-accent"}`} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-ink">{activityLabel(activity)}{activity.type !== "status" && activity.body ? <span className="text-ink-muted"> · {activity.body}</span> : null}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-ink-faint">{when(activity.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )
          )}
        </section>

        {/* Notes */}
        <section>
          <label htmlFor={`lead-note-${lead.id}`} className="mb-3 block text-sm font-medium text-ink">{t("notes")}</label>
          <textarea id={`lead-note-${lead.id}`} value={note} onChange={(event) => setNote(event.target.value)} placeholder={t("notePlaceholder")} className="min-h-24 w-full resize-y rounded-[20px] bg-canvas p-4 text-[15px] text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent" />
          <button type="button" onClick={saveNote} disabled={note.trim() === (lead.notes ?? "").trim()} className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-full bg-surface-raised px-4 text-sm text-ink transition-colors duration-150 hover:bg-line disabled:cursor-not-allowed disabled:opacity-40">
            {noteSaved && <Check className="h-3.5 w-3.5" strokeWidth={1.75} />}{noteSaved ? t("noteSaved") : t("saveNote")}
          </button>
        </section>

        <div className="flex items-center justify-between gap-3 pt-2">
          {status === "DESCARTADO"
            ? <button type="button" onClick={() => setStatus("PENDIENTE")} className="text-sm text-accent-ink transition-colors duration-150 hover:text-ink">{t("restoreLead")}</button>
            : <button type="button" onClick={() => setStatus("DESCARTADO")} className="text-sm text-ink-muted transition-colors duration-150 hover:text-ink">{t("discardLead")}</button>}
          <button type="button" onClick={() => { if (confirmDelete) onDelete(lead.id); else setConfirmDelete(true); }} className={`inline-flex items-center gap-1.5 text-sm transition-colors duration-150 ${confirmDelete ? "text-danger" : "text-ink-faint hover:text-danger"}`}><Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />{confirmDelete ? t("confirmDelete") : t("deleteLead")}</button>
        </div>
      </div>
    </aside>
  );
}

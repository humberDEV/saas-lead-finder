"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Pencil, Trash2, X } from "lucide-react";
import type { MessageTemplate } from "./crm-constants";

/** Manage message templates (Pro). `{nombre}` and `{ciudad}` are filled per lead. */
export function TemplatesDialog({
  templates, onChange, onClose,
}: {
  templates: MessageTemplate[];
  onChange: (next: MessageTemplate[]) => void;
  onClose: () => void;
}) {
  const t = useTranslations("crmPro.templates");
  const [editing, setEditing] = useState<MessageTemplate | null>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const startEdit = (template: MessageTemplate | null) => {
    setEditing(template);
    setName(template?.name ?? "");
    setBody(template?.body ?? "");
    setError(false);
  };

  const save = async (payload: { name: string; body: string }, id?: string) => {
    const response = await fetch("/api/templates", {
      method: id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(id ? { id, ...payload } : payload),
    });
    if (!response.ok) throw new Error("save_failed");
    return (await response.json()) as MessageTemplate;
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || !body.trim() || saving) return;
    setSaving(true);
    try {
      const saved = await save({ name: name.trim(), body: body.trim() }, editing?.id);
      onChange(editing ? templates.map((item) => (item.id === saved.id ? saved : item)) : [...templates, saved]);
      startEdit(null);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    onChange(templates.filter((item) => item.id !== id));
    fetch("/api/templates", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }).catch(() => {});
  };

  const addStarters = async () => {
    setSaving(true);
    try {
      const starters = (t.raw("starters") as { name: string; body: string }[]) ?? [];
      const created: MessageTemplate[] = [];
      for (const starter of starters) created.push(await save(starter));
      onChange([...templates, ...created]);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  };

  const dialog = (
    <div className="huntly-portal fixed inset-0 z-[85] flex items-end justify-center bg-transparent sm:items-center">
      <button type="button" aria-label={t("close")} onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t("title")} className="relative max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-t-[28px] bg-surface p-6 shadow-float outline-none sm:rounded-[28px] sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-medium text-ink">{t("title")}</h2>
            <p className="mt-1 text-sm text-ink-muted">{t("subtitle")}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("close")} className="-mr-2 inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-surface-raised hover:text-ink">
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        {templates.length === 0 ? (
          <div className="mt-6 rounded-[20px] bg-canvas p-5">
            <p className="text-[15px] text-ink">{t("emptyTitle")}</p>
            <p className="mt-1 text-sm text-ink-muted">{t("emptyBody")}</p>
            <button type="button" onClick={addStarters} disabled={saving} className="mt-4 inline-flex h-11 items-center rounded-full bg-accent px-5 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60">{t("addStarters")}</button>
          </div>
        ) : (
          <ul className="mt-6 space-y-2">
            {templates.map((template) => (
              <li key={template.id} className="flex items-start gap-3 rounded-[20px] bg-canvas p-4">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] text-ink">{template.name}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-ink-muted">{template.body}</p>
                </div>
                <button type="button" onClick={() => startEdit(template)} aria-label={t("edit", { name: template.name })} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-surface-raised hover:text-ink"><Pencil className="h-3.5 w-3.5" strokeWidth={1.75} /></button>
                <button type="button" onClick={() => remove(template.id)} aria-label={t("delete", { name: template.name })} className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-surface-raised hover:text-danger"><Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} /></button>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={submit} className="mt-6 space-y-3">
          <p className="text-sm font-medium text-ink">{editing ? t("editTitle") : t("newTitle")}</p>
          <label className="sr-only" htmlFor="template-name">{t("name")}</label>
          <input id="template-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder={t("name")} className="h-11 w-full rounded-full bg-canvas px-5 text-[15px] text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent" />
          <label className="sr-only" htmlFor="template-body">{t("body")}</label>
          <textarea id="template-body" value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} placeholder={t("bodyPlaceholder")} className="min-h-28 w-full resize-y rounded-[20px] bg-canvas p-4 text-[15px] leading-relaxed text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent" />
          <p className="text-xs text-ink-faint">{t("variables")}</p>
          {error && <p className="text-sm text-danger">{t("error")}</p>}
          <div className="flex items-center gap-3">
            <button type="submit" disabled={saving || !name.trim() || !body.trim()} className="inline-flex h-11 items-center rounded-full bg-accent px-5 text-sm font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover disabled:opacity-50">{t("save")}</button>
            {editing && <button type="button" onClick={() => startEdit(null)} className="text-sm text-ink-muted transition-colors duration-150 hover:text-ink">{t("cancel")}</button>}
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document === "undefined" ? null : createPortal(dialog, document.body);
}

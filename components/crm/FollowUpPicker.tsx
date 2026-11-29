"use client";

import { useLocale, useTranslations } from "next-intl";
import { Lock, X } from "lucide-react";
import { daysFromToday } from "./crm-constants";

/** Local date at 9:00, `days` from today. */
export function followUpInDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(9, 0, 0, 0);
  return date.toISOString();
}

function nextMonday(): number {
  const day = new Date().getDay(); // 0 = Sunday
  return ((8 - day) % 7) || 7;
}

export function formatFollowUp(iso: string, locale: string, t: (key: string, values?: Record<string, number>) => string): string {
  const days = daysFromToday(iso);
  if (days === 0) return t("today");
  if (days === 1) return t("tomorrow");
  if (days < 0) return t("overdue", { count: -days });
  return new Date(iso).toLocaleDateString(locale === "en" ? "en-US" : "es-ES", { weekday: "short", day: "numeric", month: "short" });
}

/**
 * Quick follow-up chips (tomorrow, in 3 days, next week, a date). On Go every
 * control stays visible and calls `onLocked`, so the user sees what Pro does.
 */
export function FollowUpPicker({
  value, locked, onChange, onLocked, idPrefix,
}: {
  value: string | null | undefined;
  locked: boolean;
  onChange: (iso: string | null) => void;
  onLocked: () => void;
  idPrefix: string;
}) {
  const t = useTranslations("crmPro.followUp");
  const locale = useLocale();
  const options = [
    { key: "tomorrow", days: 1 },
    { key: "in3", days: 3 },
    { key: "nextWeek", days: nextMonday() },
  ];
  const pick = (iso: string | null) => (locked ? onLocked() : onChange(iso));
  const dateValue = value ? new Date(value).toLocaleDateString("sv-SE") : "";

  return (
    <div>
      {value && !locked && (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-accent-soft px-4 py-2.5">
          <span className="text-sm text-ink">{t("scheduled", { when: formatFollowUp(value, locale, t) })}</span>
          <button type="button" onClick={() => onChange(null)} aria-label={t("clear")} className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-surface hover:text-ink">
            <X className="h-3.5 w-3.5" strokeWidth={1.75} />
          </button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            onClick={() => pick(followUpInDays(option.days))}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface-raised px-4 text-sm text-ink transition-colors duration-150 hover:bg-line"
          >
            {locked && <Lock className="h-3 w-3 text-ink-faint" strokeWidth={1.75} aria-hidden />}
            {t(option.key)}
          </button>
        ))}
        <label htmlFor={`${idPrefix}-follow-up-date`} className="relative inline-flex h-9 items-center rounded-full bg-surface-raised px-4 text-sm text-ink-muted transition-colors duration-150 focus-within:outline focus-within:outline-2 focus-within:outline-accent hover:bg-line">
          <span className="sr-only">{t("pickDate")}</span>
          <input
            id={`${idPrefix}-follow-up-date`}
            type="date"
            value={dateValue}
            min={new Date().toLocaleDateString("sv-SE")}
            onClick={(event) => { if (locked) { event.preventDefault(); onLocked(); } }}
            onKeyDown={(event) => { if (locked && event.key !== "Tab") { event.preventDefault(); onLocked(); } }}
            onChange={(event) => {
              if (!event.target.value) return pick(null);
              const [y, m, d] = event.target.value.split("-").map(Number);
              pick(new Date(y, m - 1, d, 9, 0, 0, 0).toISOString());
            }}
            className="w-[8.5rem] bg-transparent text-sm text-ink outline-none [color-scheme:dark]"
          />
        </label>
      </div>
    </div>
  );
}

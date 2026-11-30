"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Flame } from "lucide-react";

type Streak = { current: number; best: number; activeToday: boolean; today: string; days: string[] };

function lastDays(today: string, n: number): string[] {
  const out: string[] = [];
  const base = new Date(`${today}T12:00:00Z`);
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/**
 * Days in a row contacting someone. The flame lights once today counts.
 * Refreshes on the "huntly:streak" event fired after any contact.
 */
export default function StreakCard() {
  const t = useTranslations("today.streak");
  const locale = useLocale();
  const [streak, setStreak] = useState<Streak | null>(null);
  const [bump, setBump] = useState(0);

  const load = useCallback(() => {
    fetch("/api/streak").then((r) => (r.ok ? r.json() : null)).then((data) => {
      if (!data) return;
      setStreak((prev) => {
        if (prev && data.current > prev.current) setBump((b) => b + 1);
        return data;
      });
    }).catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const onTouch = () => window.setTimeout(load, 400);
    window.addEventListener("huntly:streak", onTouch);
    return () => window.removeEventListener("huntly:streak", onTouch);
  }, [load]);

  const days = streak ? lastDays(streak.today, 7) : [];
  const active = new Set(streak?.days ?? []);
  const weekday = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-US" : "es-ES", { weekday: "narrow", timeZone: "UTC" });

  return (
    <section aria-label={t("label")} className="rounded-[28px] bg-surface p-6 shadow-panel ring-1 ring-line/55">
      <div className="flex items-center gap-4">
        <span key={bump} className={`inline-flex ${bump ? "animate-note-pop" : ""}`}>
          <Flame className={`h-9 w-9 transition-colors duration-200 ${streak?.activeToday ? "fill-warning text-warning" : "text-ink-faint"}`} strokeWidth={1.5} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[34px] font-medium leading-none tabular-nums text-ink">
            {streak ? streak.current : "–"}
            <span className="ml-2 text-base text-ink-muted">{t("days", { count: streak?.current ?? 0 })}</span>
          </p>
          <p className="mt-1.5 text-sm text-ink-muted">
            {!streak ? t("loading") : streak.activeToday ? t("doneToday") : streak.current > 0 ? t("keepIt") : t("start")}
          </p>
        </div>
      </div>
      <ol className="mt-5 grid grid-cols-7 gap-1.5" aria-label={t("week")}>
        {days.map((day) => {
          const on = active.has(day);
          const isToday = day === streak?.today;
          return (
            <li key={day} className="flex flex-col items-center gap-1.5">
              <span className={`h-2 w-full rounded-full transition-colors duration-200 ${on ? "bg-warning" : isToday ? "bg-line ring-1 ring-warning/50" : "bg-line"}`} />
              <span className={`text-[11px] ${isToday ? "text-ink" : "text-ink-faint"}`}>{weekday(day)}</span>
            </li>
          );
        })}
      </ol>
      {streak && streak.best > streak.current && <p className="mt-4 text-xs text-ink-faint">{t("best", { count: streak.best })}</p>}
    </section>
  );
}

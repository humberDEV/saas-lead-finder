"use client";

import { useTranslations } from "next-intl";
import type { BillingInterval } from "@/lib/plans";

/** Monthly / annual switch. The saving is stated, the monthly price is never struck through. */
export default function BillingToggle({
  value, onChange, tone = "surface", className = "",
}: {
  value: BillingInterval;
  onChange: (next: BillingInterval) => void;
  tone?: "surface" | "canvas";
  className?: string;
}) {
  const t = useTranslations("planCards");
  const base = tone === "surface" ? "bg-surface" : "bg-canvas";
  return (
    <div role="radiogroup" aria-label={t("billing")} className={`inline-flex items-center gap-1 rounded-full p-1 shadow-soft ${base} ${className}`}>
      {(["monthly", "annual"] as BillingInterval[]).map((item) => (
        <button
          key={item}
          type="button"
          role="radio"
          aria-checked={value === item}
          onClick={() => onChange(item)}
          className={`inline-flex h-10 items-center gap-2 rounded-full px-5 text-[15px] transition-colors duration-150 ${value === item ? "bg-ink text-canvas" : "text-ink-muted hover:text-ink"}`}
        >
          {t(item)}
          {item === "annual" && (
            <span className={`text-xs transition-colors duration-150 ${value === item ? "text-canvas/70" : "text-success"}`}>{t("save")}</span>
          )}
        </button>
      ))}
    </div>
  );
}

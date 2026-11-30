"use client";

import { Link } from "@/i18n/navigation";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, X } from "lucide-react";
import { PLANS } from "@/lib/plans";
import { trackClient } from "./crm-constants";

export type UpgradeTrigger =
  | "lead_cap"
  | "lead_cap_near"
  | "follow_up"
  | "deal_value"
  | "activity"
  | "templates"
  | "export"
  | "today"
  | "call_outcome"
  | "weekly"
  | "morning_email";

const seen = new Set<string>();

/**
 * Inline upgrade note shown at the moment a Go user reaches for a Pro tool.
 * Never a blocking modal, never a fake discount: what Pro does, its price, a way out.
 */
export function UpgradePrompt({
  trigger,
  onDismiss,
  tone = "soft",
  className = "",
}: {
  trigger: UpgradeTrigger;
  onDismiss?: () => void;
  tone?: "soft" | "field";
  className?: string;
}) {
  const t = useTranslations("crmPro.upgrade");

  useEffect(() => {
    if (seen.has(trigger)) return;
    seen.add(trigger);
    trackClient("upgrade_prompt_viewed", { trigger });
  }, [trigger]);

  const field = tone === "field";
  return (
    <div
      role="note"
      className={`relative rounded-[22px] p-5 ${field ? "bg-white/[0.07] text-field-ink" : "bg-accent-soft text-ink"} ${className}`}
    >
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("dismiss")}
          className={`absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-150 ${field ? "text-field-muted hover:bg-white/10 hover:text-field-ink" : "text-ink-faint hover:bg-surface hover:text-ink"}`}
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      )}
      <p className="pr-8 text-[15px] font-medium leading-snug">{t(`${trigger}.title`)}</p>
      <p className={`mt-1.5 text-sm leading-relaxed ${field ? "text-field-muted" : "text-ink-muted"}`}>{t(`${trigger}.body`)}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link
          href={`/pricing?plan=pro&from=${trigger}`}
          onClick={() => trackClient("upgrade_prompt_clicked", { trigger })}
          className={`group inline-flex h-10 items-center gap-2 rounded-full px-5 text-sm font-medium transition-colors duration-150 ${field ? "bg-field-ink text-field hover:bg-white/90" : "bg-accent text-on-accent hover:bg-accent-hover"}`}
        >
          {t("cta", { price: PLANS.pro.priceMonthly })}
          <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.75} />
        </Link>
        <span className={`text-xs ${field ? "text-field-muted" : "text-ink-faint"}`}>{t("fineprint")}</span>
      </div>
    </div>
  );
}

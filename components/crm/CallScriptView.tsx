"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, Copy } from "lucide-react";
import type { CallScript } from "@/lib/messages/library";

/** The call, step by step: open, ask, answer the usual objections, close. */
export function CallScriptView({ script, className = "", compact = false }: { script: CallScript; className?: string; compact?: boolean }) {
  const t = useTranslations("crmPro.script");
  const [open, setOpen] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const block = compact ? "rounded-[18px] bg-surface p-4" : "rounded-[18px] bg-canvas p-4";

  return (
    <div className={`space-y-3 ${className}`}>
      <div className={block}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-ink-faint">{t("opener")}</p>
          <button type="button" onClick={() => { navigator.clipboard.writeText(script.opener); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }} className="inline-flex items-center gap-1 text-xs text-accent-ink transition-colors duration-150 hover:text-ink">
            <Copy className="h-3 w-3" strokeWidth={1.75} />{copied ? t("copied") : t("copy")}
          </button>
        </div>
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink">{script.opener}</p>
      </div>
      <div className={block}>
        <p className="text-xs text-ink-faint">{t("questions")}</p>
        <ul className="mt-1.5 space-y-1.5">
          {script.questions.map((q) => <li key={q} className="text-[15px] leading-relaxed text-ink">{q}</li>)}
        </ul>
      </div>
      <div className={block}>
        <p className="text-xs text-ink-faint">{t("objections")}</p>
        <ul className="mt-1">
          {script.objections.map((item, i) => (
            <li key={item.says}>
              <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} className="flex w-full items-center justify-between gap-3 py-2.5 text-left text-[15px] text-ink">
                {item.says}
                <ChevronDown className={`h-4 w-4 shrink-0 text-ink-faint transition-transform duration-200 ${open === i ? "rotate-180" : ""}`} strokeWidth={1.75} />
              </button>
              {open === i && <p className="pb-3 text-[15px] leading-relaxed text-ink-muted">{item.answer}</p>}
            </li>
          ))}
        </ul>
      </div>
      <div className={block}>
        <p className="text-xs text-ink-faint">{t("close")}</p>
        <p className="mt-1.5 text-[15px] leading-relaxed text-ink">{script.close}</p>
      </div>
    </div>
  );
}

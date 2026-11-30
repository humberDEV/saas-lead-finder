"use client";

import { useEffect, useState } from "react";
import { ArrowRight, MessageCircle, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname } from "next/navigation";
import { Link } from "@/i18n/navigation";

const KEY = "huntly:assistant-bubble-dismissed";

/**
 * Small floating bubble, bottom right: tells people they can use Huntly from
 * Claude, ChatGPT or Codex. Shows a couple of seconds after load, until dismissed or opened.
 */
function BubbleIcon({ small = false }: { small?: boolean }) {
  return (
    <span aria-hidden className={`relative flex shrink-0 items-center justify-center rounded-full bg-accent text-on-accent motion-safe:animate-[huntly-bubble-wave_1.6s_ease-in-out_2.8s_2] ${small ? "h-7 w-7" : "h-9 w-9"}`}>
      <MessageCircle size={small ? 14 : 17} strokeWidth={2} />
      <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-success ring-2 ring-surface-raised" />
    </span>
  );
}

export function AssistantBubble() {
  const t = useTranslations("assistantBubble");
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(KEY)) return;
    const timer = window.setTimeout(() => setVisible(true), 2500);
    return () => window.clearTimeout(timer);
  }, []);

  const dismiss = () => {
    localStorage.setItem(KEY, "1");
    setVisible(false);
  };

  // Not on the page that already explains it.
  if (!visible || pathname.includes("/settings")) return null;

  return (
    <aside
      aria-label={t("label")}
      className="fixed bottom-[calc(8.5rem+env(safe-area-inset-bottom,0px))] right-3 z-40 motion-safe:animate-[huntly-bubble-in_260ms_cubic-bezier(0.22,1,0.36,1)_both] md:bottom-6 md:right-6"
    >
      {/* Phone: one-line pill. */}
      <div className="flex items-center gap-1 rounded-full bg-surface-raised py-1 pl-1 pr-1 shadow-float ring-1 ring-line/60 md:hidden">
        <Link href="/settings#assistants" onClick={dismiss} className="flex min-h-9 items-center gap-2 pr-1 text-[13px] text-ink">
          <BubbleIcon small />
          {t("short")}
        </Link>
        <button type="button" onClick={dismiss} aria-label={t("dismiss")}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-line hover:text-ink">
          <X size={14} aria-hidden />
        </button>
      </div>

      {/* Larger screens: small card. */}
      <div className="relative hidden w-[19rem] rounded-[24px] rounded-br-[8px] bg-surface-raised p-4 pr-10 shadow-float ring-1 ring-line/60 md:block">
        <div className="flex items-start gap-3">
          <BubbleIcon />
          <div className="min-w-0">
            <p className="text-[15px] text-ink">{t("title")}</p>
            <p className="mt-1 text-sm leading-relaxed text-ink-muted">{t("body")}</p>
            <Link href="/settings#assistants" onClick={dismiss}
              className="mt-2 inline-flex min-h-9 items-center gap-1 text-sm text-accent-ink transition-colors duration-150 hover:text-ink">
              {t("cta")}<ArrowRight size={14} aria-hidden />
            </Link>
          </div>
        </div>
        <button type="button" onClick={dismiss} aria-label={t("dismiss")}
          className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-line hover:text-ink">
          <X size={15} aria-hidden />
        </button>
      </div>
    </aside>
  );
}

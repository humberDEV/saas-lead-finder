"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight, Check, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { quoteLink, quoteRequest } from "./quote-ui";

type Acceptance = { id: string; name: string };
const path = "/api/quotes/notifications";

export function QuoteAcceptanceNotices({ celebrate }: { celebrate?: () => void }) {
  const locale = useLocale();
  const t = useTranslations("quotes");
  const [quotes, setQuotes] = useState<Acceptance[]>([]);
  const surface = celebrate ? "clients" : "today";

  async function dismiss(id: string) {
    try {
      await quoteRequest(path, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [id], surface }),
      });
      setQuotes((current) => current.filter((item) => item.id !== id));
    } catch { /* keep the notice available if dismissal fails */ }
  }

  useEffect(() => {
    const controller = new AbortController();
    quoteRequest<Acceptance[]>(`${path}?surface=${surface}`, { signal: controller.signal }).then(async (pending) => {
      if (controller.signal.aborted || !pending.length) return;
      setQuotes(pending);
      if (celebrate) window.dispatchEvent(new Event("huntly:leads"));
      if (celebrate) {
        const { count } = await quoteRequest<{ count: number }>(path, {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
          body: JSON.stringify({ ids: pending.map(({ id }) => id), surface }),
        });
        if (!controller.signal.aborted && count > 0) celebrate();
      }
    }).catch(() => { /* the next visit retries pending notifications */ });
    return () => controller.abort();
  }, [celebrate, surface]);

  if (!quotes.length) return null;
  return (
    <section className="mb-5 rounded-[24px] bg-surface px-5 py-3" aria-label={t("notices")} aria-live="polite">
      <ul className="space-y-1">
        {quotes.map((quote) => (
          <li key={quote.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <Check size={17} className="shrink-0 text-success" aria-hidden />
            <span className="min-w-0 flex-1 break-words text-ink">{t("acceptedNotice", { name: quote.name })}</span>
            <Link href={`/${locale}/quotes/${quote.id}`} className={`${quoteLink} inline-flex min-h-10 items-center gap-1`}>{t("viewQuote")}<ArrowUpRight size={14} aria-hidden /></Link>
            {!celebrate && <button type="button" aria-label={t("dismissNotice", { name: quote.name })} className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] text-ink-muted hover:bg-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" onClick={() => dismiss(quote.id)}><X size={16} aria-hidden /></button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

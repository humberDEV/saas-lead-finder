"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, FileText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { formatQuoteMoney, quoteTotals, type Quote, type QuoteStatus } from "@/lib/quotes/model";
import { quoteHeading, quoteLink, quoteRequest, quoteSecondary } from "./quote-ui";
import { useSidebar } from "@/app/[locale]/(app)/SidebarContext";

type Row = Pick<Quote, "id" | "number" | "title" | "status" | "items" | "discount" | "taxRate" | "currency" | "createdAt"> & { customerName: string };
const filters = ["all", "draft", "sent", "accepted"] as const;
type Filter = typeof filters[number];
const statusColor: Record<QuoteStatus, string> = {
  draft: "text-ink-muted", sent: "text-accent-ink", viewed: "text-accent-ink",
  accepted: "text-success", rejected: "text-danger", expired: "text-ink-muted",
};

export function QuoteList() {
  const t = useTranslations("quotes");
  const locale = useLocale();
  const { sectionCache } = useSidebar();
  const [all, setAll] = useState<Row[] | null>((sectionCache.current.quotes as Row[] | undefined) ?? null);
  const [filter, setFilter] = useState<Filter>("all");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    quoteRequest<Row[]>("/api/quotes", { signal: controller.signal }).then((rows) => {
      sectionCache.current.quotes = rows;
      setAll(rows);
    }).catch((err: Error) => {
      if (!controller.signal.aborted) setError(err.message);
    });
    return () => controller.abort();
  }, [retry, sectionCache]);

  const rows = all?.filter((row) => filter === "all" || row.status === filter ||
    (filter === "sent" && ["viewed", "rejected", "expired"].includes(row.status)));
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });

  return (
    <div className="h-full overflow-y-auto">
      <main className="mx-auto w-full max-w-[1200px] px-4 pb-24 pt-8 sm:px-6 lg:px-10 lg:pt-10">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <h1 className={quoteHeading}>{t("title")}</h1>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-muted">{t("list.subtitle")}</p>
          </div>
          <Link href={`/${locale}/settings#business-profile`} className={quoteSecondary}>{t("list.brand")}</Link>
        </header>
        {error ? <div className="space-y-3">
          <p role="alert" className="text-ink-muted">{t(error === "unavailable" ? "errors.unavailable" : "errors.load")}</p>
          <button type="button" className={quoteSecondary} onClick={() => { setError(""); setRetry((n) => n + 1); }}>{t("retry")}</button>
        </div> : !rows ? <div role="status" aria-label={t("loading")} className="space-y-2">
          {[0, 1, 2].map((key) => <div key={key} className="h-20 animate-pulse rounded-[24px] bg-surface motion-reduce:animate-none" />)}
        </div> : (
          <>
            <fieldset className="mb-5 flex flex-wrap gap-2">
              <legend className="sr-only">{t("list.filter")}</legend>
              {filters.map((key) => (
                <label key={key} className="cursor-pointer">
                  <input type="radio" name="quote-filter" value={key} checked={filter === key} onChange={() => setFilter(key)} className="peer sr-only" />
                  <span className="inline-flex min-h-11 items-center rounded-[12px] px-3 text-sm text-ink-muted transition-colors duration-150 hover:bg-surface peer-checked:bg-surface-raised peer-checked:text-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">{t(`list.filters.${key}`)}</span>
                </label>
              ))}
            </fieldset>
            {rows.length ? (
              <ul className="space-y-2">
                {rows.map((row) => (
                  <li key={row.id}>
                    <Link href={`/${locale}/quotes/${row.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-2 rounded-[24px] bg-surface p-4 transition-colors duration-150 hover:bg-surface-raised focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center sm:px-5">
                      <span className="min-w-0">
                        <span className="block break-words text-base font-medium text-ink">{row.customerName}</span>
                        <span className="mt-0.5 block truncate text-sm text-ink-muted">{row.number} · {row.title}</span>
                      </span>
                      <span className="max-w-[9.5rem] break-words text-right text-base tabular-nums text-ink sm:max-w-none sm:text-left">{formatQuoteMoney(quoteTotals(row).total, row.currency, locale)}</span>
                      <span className={`text-sm ${statusColor[row.status]}`}>{t(`status.${row.status}`)}</span>
                      <span className="self-end text-right text-sm text-ink-muted">{date.format(new Date(row.createdAt))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <section className="rounded-[28px] bg-surface p-6 sm:p-9">
                <FileText size={23} className="mb-3 text-accent-ink" aria-hidden />
                <h2 className="font-display text-xl font-medium text-ink">{t(all?.length ? "list.emptyFilter" : "list.empty")}</h2>
                {!all?.length && <>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-muted">{t("list.emptyHelp")}</p>
                  <Link href={`/${locale}/crm`} className={`${quoteLink} mt-4 inline-flex min-h-11 items-center gap-2 text-sm`}>{t("list.leads")} <ArrowRight size={16} aria-hidden /></Link>
                </>}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

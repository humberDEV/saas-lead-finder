"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Plus, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSidebar } from "../SidebarContext";
import { useSearchHistory } from "@/hooks/useSearchHistory";
import { quoteHeading, quoteInput, quotePrimary, quoteSecondary } from "@/components/quotes/quote-ui";

export default function HistoryPage() {
  const t = useTranslations("historyPage");
  const locale = useLocale();
  const { setPendingHistoryId, searchWorkspace } = useSidebar();
  const router = useRouter();
  const { history, loading, error, retry } = useSearchHistory();
  const [query, setQuery] = useState("");
  const visibleHistory = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase(locale);
    return history.filter((item) => !needle || `${item.niche} ${item.city}`.toLocaleLowerCase(locale).includes(needle));
  }, [history, query, locale]);
  const date = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });

  function newSearch() {
    searchWorkspace.current = null;
    router.push(`/${locale}/search`);
  }

  return <div className="h-full overflow-y-auto">
    <main className="mx-auto w-full max-w-[1200px] px-4 pb-24 pt-8 sm:px-6 lg:px-10 lg:pt-10">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <h1 className={quoteHeading}>{t("title")}</h1>
          <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-muted">{t("subtitle")}</p>
        </div>
        <button type="button" onClick={newSearch} className={quotePrimary}><Plus size={17} aria-hidden />{t("searchNow")}</button>
      </header>
      {loading ? <div className="space-y-3" role="status" aria-label={t("loading")}>
        {[0, 1, 2].map((key) => <div key={key} className="h-24 animate-pulse rounded-[24px] bg-surface" />)}
      </div> : error ? <div className="space-y-3 rounded-[28px] bg-surface p-6">
        <p className="text-sm text-ink-muted" role="alert">{t("loadError")}</p>
        <button type="button" className={quoteSecondary} onClick={retry}>{t("retry")}</button>
      </div> : history.length === 0 ? <section className="rounded-[28px] bg-surface p-6 sm:p-8">
        <h2 className="font-display text-xl font-medium text-ink">{t("emptyTitle")}</h2>
        <p className="mt-2 max-w-lg text-sm text-ink-muted">{t("emptyDesc")}</p>
        <button type="button" onClick={newSearch} className={`${quoteSecondary} mt-5`}><Plus size={16} aria-hidden />{t("searchNow")}</button>
      </section> : <section aria-label={t("title")}>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-muted">{t("resultCount", { count: visibleHistory.length })}</p>
          <label className="relative block w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <span className="sr-only">{t("searchPlaceholder")}</span>
            <input name="history-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("searchPlaceholder")} className={`${quoteInput} pl-10`} />
          </label>
        </div>
        {visibleHistory.length === 0 ? <p className="rounded-[28px] bg-surface p-8 text-sm text-ink-muted">{t("noMatches")}</p> : <ul className="space-y-2">
          {visibleHistory.map((item) => <li key={item.id}>
            <button type="button" onClick={() => { setPendingHistoryId(item.id); router.push(`/${locale}/search`); }}
              className="group grid min-h-24 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-[24px] bg-surface px-5 py-4 text-left transition-colors duration-150 hover:bg-surface-raised sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_auto] sm:px-6">
              <span className="min-w-0">
                <span className="block break-words text-base font-medium text-ink">{item.niche}</span>
                <span className="mt-1 block break-words text-sm text-ink-muted">{item.city}</span>
              </span>
              <span className="hidden text-sm text-ink-muted sm:block">{date.format(new Date(item.created_at))}</span>
              <span className="flex items-center gap-3 text-sm tabular-nums text-ink-muted">{t("businessCount", { count: item.result_count })}<ArrowUpRight size={17} className="text-accent-ink" aria-hidden /></span>
              <span className="col-span-2 text-xs text-ink-muted sm:hidden">{date.format(new Date(item.created_at))}</span>
            </button>
          </li>)}
        </ul>}
      </section>}
    </main>
  </div>;
}

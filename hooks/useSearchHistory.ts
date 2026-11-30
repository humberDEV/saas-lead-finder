"use client";

import { useEffect, useState } from "react";
import { useSidebar } from "@/app/[locale]/(app)/SidebarContext";
import type { SearchHistoryItem } from "@/lib/search-workspace";

export function useSearchHistory() {
  const { historyCache, historyVersion } = useSidebar();
  const [history, setHistory] = useState<SearchHistoryItem[]>(historyCache.current?.rows ?? []);
  const [loading, setLoading] = useState(historyCache.current === null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (historyCache.current?.version === historyVersion && retry === 0) return;
    const controller = new AbortController();
    fetch("/api/history", { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error("history_failed");
      return response.json();
    }).then((data) => {
      if (!Array.isArray(data)) throw new Error("history_invalid");
      historyCache.current = { rows: data, version: historyVersion };
      setHistory(data);
      setError(false);
    }).catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [historyCache, historyVersion, retry]);
  return { history, loading, error, retry: () => setRetry((value) => value + 1) };
}

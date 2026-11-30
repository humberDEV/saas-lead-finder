"use client";

import { useState, useEffect, useRef, lazy, Suspense, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import ScoreNote from "@/components/ScoreNote";
import {
  MapPin, Star, Phone, MessageCircle,
  Search, Clock, PartyPopper, Map, MapPin as MapPinIcon, X,
  BookmarkPlus, Trash2, ChevronDown, Shuffle, List as ListIcon, Store,
} from "lucide-react";
import { usePickerWheel, PickerWheelOverlay } from "@/components/gacha";
import {
  SearchFeedbackToast,
  type SearchFeedback,
} from "@/components/search/SearchFeedbackToast";
import { SearchResultsGuidance } from "@/components/search/SearchResultsGuidance";
import { AppToast } from "@/components/ui/AppToast";
import { useTimedToast } from "@/hooks/useTimedToast";
import { UpgradePrompt } from "@/components/crm/UpgradePrompt";
import {
  analyzeSearchResults,
  suggestAlternateNiches,
  type SearchResultInsights,
} from "@/lib/search-result-insights";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useTranslations, useLocale } from "next-intl";
import type { Place } from "@/types";
import { useSidebar } from "../SidebarContext";
import CITIES, { CITIES_EN } from "@/lib/cities";
import { quoteHeading, quotePrimary, quoteSecondary, quoteInput } from "@/components/quotes/quote-ui";
import { countLeadOpportunities } from "@/lib/count-opportunities";
import { AppPage, AppSection, appPanel, appRow } from "@/components/app/AppPage";
import RotatingWord from "@/app/[locale]/landing/RotatingWord";
import { useSearchHistory } from "@/hooks/useSearchHistory";

const MapPickerModal = lazy(() => import("@/components/MapPickerModal"));

/**
 * A search keeps running if the user leaves Buscar. When they come back while it is still
 * running, the new page waits for it and shows its results (kept in the shared workspace).
 * Resolves to the error message, or null.
 */
let inFlightSearch: Promise<string | null> | null = null;

const searchFieldClass = quoteInput;

function CardIconAction({
  label,
  onClick,
  href,
  children,
  className = "",
}: {
  label: string;
  onClick?: () => void;
  href?: string;
  children: ReactNode;
  className?: string;
}) {
  const base =
    "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line px-3 text-xs font-medium text-ink-muted hover:border-accent hover:text-ink transition-colors";

  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        title={label}
        aria-label={label}
        className={`${base} ${className}`}
      >
        {children}
        <span>{label}</span>
      </a>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`${base} ${className}`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}

const searchSegment = "min-w-0";
const searchBox = "relative flex h-14 items-center rounded-[16px] border border-line bg-canvas pl-12 pr-4 transition-[border-color,box-shadow] duration-150 hover:border-ink-faint/60 focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/20";
const searchBoxIcon = "pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted";
const searchBareField = "block h-[46px] w-full min-w-0 truncate bg-transparent p-0 text-base text-ink placeholder:text-ink-faint focus:outline-none";

function SegmentTool({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label}
      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-surface-raised hover:text-accent-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40">
      {children}
    </button>
  );
}

function useTimeAgo() {
  const t = useTranslations("dashboard.timeAgo");
  return (dateStr: string): string => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (mins < 60) return t("minutes", { count: mins });
    if (hours < 24) return t("hours", { count: hours });
    if (days < 7) return t("days", { count: days });
    return t("weeks", { count: Math.floor(days / 7) });
  };
}

export default function Dashboard() {
  const t = useTranslations("dashboard");
  const tw = useTranslations("searchWorkspace");
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const tResults = useTranslations("dashboard.results");
  const tSearch = useTranslations("dashboard.search");
  const tUpgrade = useTranslations("dashboard.upgrade");
  const tHistory = useTranslations("dashboard.history");
  const { toast: appToast, show: showAppToast, dismiss: dismissAppToast } = useTimedToast();
  const timeAgo = useTimeAgo();
  const locale = useLocale();

  const VALIDATED_NICHES = t.raw("niches") as string[];
  const RANDOM_CITIES = locale === "en" ? CITIES_EN : CITIES;

  const {
    credits,
    bonusTokens,
    searchWorkspace,
    refreshCredits,
    decrementCredits,
    refreshHistory,
    pendingHistoryId,
    setPendingHistoryId,
    newSearchVersion,
  } = useSidebar();

  const { history: recentSearches } = useSearchHistory();
  const searchParams = useSearchParams();
  const justUpgraded = searchParams.get("upgraded") === "1";
  const prefilledNiche = searchParams.get("niche");
  const prefilledCity = searchParams.get("city");
  const [showUpgradeBanner, setShowUpgradeBanner] = useState(justUpgraded);


  useEffect(() => {
    if (justUpgraded) refreshCredits();
  }, [justUpgraded, refreshCredits]);

  const savedSearch = searchWorkspace.current;
  const [niche, setNiche] = useState(savedSearch?.niche ?? VALIDATED_NICHES[0]);
  const [customNiche, setCustomNiche] = useState(savedSearch?.customNiche ?? "");
  const [city, setCity] = useState(savedSearch?.city ?? "");
  const customMode = customNiche !== "" || niche === "custom";

  // Pre-fill from query params (e.g. from dashboard recommendations)
  useEffect(() => {
    if (prefilledNiche) {
      const match = VALIDATED_NICHES.find(
        (n) => n.toLowerCase() === prefilledNiche.toLowerCase()
      );
      if (match) {
        setNiche(match);
        setCustomNiche("");
      } else {
        setCustomNiche(prefilledNiche);
      }
    }
    if (prefilledCity) setCity(prefilledCity);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [citySuggestions, setCitySuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [hasSearched, setHasSearched] = useState(savedSearch?.hasSearched ?? false);
  const autocompleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cityInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Place[]>(savedSearch?.results ?? []);
  const [hiddenIndexes, setHiddenIndexes] = useState<number[]>(savedSearch?.hiddenIndexes ?? []);
  const [leadCapBlocked, setLeadCapBlocked] = useState(false);
  const tPro = useTranslations("crmPro");
  const [expandedMessageIndexes, setExpandedMessageIndexes] = useState<number[]>(savedSearch?.expandedMessages ?? []);
  const [expandedCardIndexes, setExpandedCardIndexes] = useState<number[]>(savedSearch?.expandedCards ?? []);
  const [searchFeedback, setSearchFeedback] = useState<SearchFeedback | null>(null);
  const [resultInsights, setResultInsights] = useState<SearchResultInsights | null>(() => savedSearch?.results.length ? analyzeSearchResults(savedSearch.results) : null);
  const [suggestedNiches, setSuggestedNiches] = useState<string[]>([]);
  const [lastSearchNiche, setLastSearchNiche] = useState(savedSearch?.lastSearchNiche ?? "");
  const [showWithWebLeads, setShowWithWebLeads] = useState(savedSearch?.showWithWebLeads ?? false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [historyContext, setHistoryContext] = useState<{ niche: string; city: string; createdAt: string } | null>(savedSearch?.historyContext ?? null);
  const [currentHistoryId, setCurrentHistoryId] = useState<string | null>(savedSearch?.historyId ?? null);
  // "See 20 more": page two of the same search, no extra credit.
  const [moreQuery, setMoreQuery] = useState<{ niche: string; city: string } | null>(savedSearch?.moreQuery ?? null);
  const [loadingMore, setLoadingMore] = useState(false);

  const resultsRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);

  // Map picker
  const [showMapPicker, setShowMapPicker] = useState(false);

  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const autocompleteController = useRef<AbortController | null>(null);

  useEffect(() => {
    searchWorkspace.current = {
      niche, customNiche, city, results, hiddenIndexes, hasSearched,
      expandedMessages: expandedMessageIndexes, expandedCards: expandedCardIndexes,
      historyContext, historyId: currentHistoryId, moreQuery, lastSearchNiche, showWithWebLeads,
    };
  }, [niche, customNiche, city, results, hiddenIndexes, hasSearched, expandedMessageIndexes, expandedCardIndexes,
    historyContext, currentHistoryId, moreQuery, lastSearchNiche, showWithWebLeads, searchWorkspace]);

  useEffect(() => {
    const running = inFlightSearch;
    if (!running) return;
    let active = true;
    setLoading(true);
    setHasSearched(true);
    running.then((message) => {
      if (!active) return;
      const saved = searchWorkspace.current;
      if (message) setError(message);
      if (saved) {
        setResults(saved.results);
        setResultInsights(saved.results.length ? analyzeSearchResults(saved.results) : null);
        setCurrentHistoryId(saved.historyId);
        setMoreQuery(saved.moreQuery);
        setLastSearchNiche(saved.lastSearchNiche);
      }
      setLoading(false);
    });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest('[role="combobox"], [role="listbox"]')) setShowSuggestions(false);
    };
    document.addEventListener("click", close);
    return () => {
      document.removeEventListener("click", close);
      autocompleteController.current?.abort();
      if (autocompleteTimer.current) clearTimeout(autocompleteTimer.current);
    };
  }, []);

  const loadMoreResults = async () => {
    if (!moreQuery || loadingMore) return;
    setLoadingMore(true);
    try {
      const params = new URLSearchParams({ niche: moreQuery.niche, city: moreQuery.city, locale, ...(currentHistoryId ? { historyId: currentHistoryId } : {}) });
      const res = await fetch(`/api/search/more?${params}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error);
      const more: Place[] = data.results || [];
      if (more.length) {
        setResults((prev) => {
          const next = [...prev, ...more];
          setResultInsights(analyzeSearchResults(next));
          return next;
        });
      }
      setMoreQuery(null);
    } catch {
      showAppToast({ variant: "warning", title: tResults("moreError") });
    } finally {
      setLoadingMore(false);
    }
  };

  const dismissSearchFeedback = () => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setSearchFeedback(null);
  };

  const showSearchFeedback = (feedback: SearchFeedback, durationMs: number) => {
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    setSearchFeedback(feedback);
    feedbackTimerRef.current = setTimeout(() => {
      setSearchFeedback(null);
      feedbackTimerRef.current = null;
    }, durationMs);
  };

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  // Watch for new search signal from sidebar button
  const prevNewSearchVersion = useRef(newSearchVersion);
  useEffect(() => {
    if (newSearchVersion > prevNewSearchVersion.current) {
      prevNewSearchVersion.current = newSearchVersion;
      setHasSearched(false);
      setResultInsights(null);
      setResults([]); setMoreQuery(null);
      setExpandedMessageIndexes([]);
      setError(null);
      setHistoryContext(null);
      setCurrentHistoryId(null);
      mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [newSearchVersion]);

  // Watch for history selection from sidebar
  useEffect(() => {
    if (!pendingHistoryId) return;
    const id = pendingHistoryId;
    setPendingHistoryId(null);

    setLoading(true);
    setError(null);
    setResults([]); setMoreQuery(null);
    setHiddenIndexes([]);
    setExpandedMessageIndexes([]);

    fetch(`/api/history/${id}`)
      .then((r) => { if (!r.ok) throw new Error("history_failed"); return r.json(); })
      .then((data) => {
        const found = data.results ?? [];
        if (VALIDATED_NICHES.includes(data.niche)) { setNiche(data.niche); setCustomNiche(""); }
        else setCustomNiche(data.niche ?? "");
        setCity(data.city ?? "");
        setHasSearched(true);
        setResults(found);
        const insights = analyzeSearchResults(found);
        setResultInsights(insights);
        setSuggestedNiches(suggestAlternateNiches(data.niche, VALIDATED_NICHES));
        setLastSearchNiche(data.niche);
        setShowWithWebLeads(false);
        setCurrentHistoryId(id);
        setHistoryContext({ niche: data.niche, city: data.city, createdAt: data.createdAt });
        const opportunities = countLeadOpportunities(found);
        if (insights.prime > 0) {
          showSearchFeedback(
            { kind: "found", count: opportunities, total: found.length },
            3500
          );
          setTimeout(() => {
            resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 150);
        } else if (found.length > 0) {
          showSearchFeedback(
            { kind: "weak", prime: insights.prime, total: found.length },
            7000
          );
        }
      })
      .catch(() => setError(tHistory("loadError")))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingHistoryId]);

  const handleSearch = async (
    e?: React.FormEvent,
    overrideNiche?: string,
    overrideCity?: string
  ) => {
    if (e) e.preventDefault();

    if (loading) return;
    if (credits !== null && credits + bonusTokens <= 0) {
      router.push(`/${locale}/pricing?from=search_limit`);
      return;
    }
    const finalNiche = (overrideNiche ?? (customNiche || niche)).trim();
    const finalCity = (overrideCity ?? city).trim();
    if (!finalNiche || !finalCity) return;

    if (overrideNiche) {
      if (VALIDATED_NICHES.includes(overrideNiche)) {
        setNiche(overrideNiche);
        setCustomNiche("");
      } else {
        setCustomNiche(overrideNiche);
      }
    }
    if (overrideCity) setCity(overrideCity);

    setLoading(true);
    setError(null);
    setResults([]); setMoreQuery(null);
    setHiddenIndexes([]);
    setExpandedMessageIndexes([]);
    setHistoryContext(null);
    setHasSearched(true);
    dismissSearchFeedback();
    setResultInsights(null);
    setSuggestedNiches([]);
    setShowWithWebLeads(false);
    setLastSearchNiche(finalNiche);

    let finish: (message: string | null) => void = () => {};
    inFlightSearch = new Promise((resolve) => { finish = resolve; });
    try {
      const res = await fetch(
        `/api/search?niche=${encodeURIComponent(finalNiche)}&city=${encodeURIComponent(finalCity)}&locale=${locale}`
      );

      let data: any;
      try {
        data = await res.json();
      } catch {
        throw new Error(tHistory("serverError", { status: res.status }));
      }

      if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);

      const found: Place[] = data.results || [];
      searchWorkspace.current = {
        niche: VALIDATED_NICHES.includes(finalNiche) ? finalNiche : "custom",
        customNiche: VALIDATED_NICHES.includes(finalNiche) ? "" : finalNiche,
        city: finalCity, results: found, hiddenIndexes: [], hasSearched: true,
        expandedMessages: [], expandedCards: [], historyContext: null,
        historyId: data.historyId ?? null,
        moreQuery: data.hasMore ? { niche: finalNiche, city: finalCity } : null,
        lastSearchNiche: finalNiche, showWithWebLeads: false,
      };
      setResults(found);
      const insights = analyzeSearchResults(found);
      setResultInsights(insights);
      setSuggestedNiches(suggestAlternateNiches(finalNiche, VALIDATED_NICHES));
      setCurrentHistoryId(data.historyId ?? null);
      setMoreQuery(data.hasMore ? { niche: finalNiche, city: finalCity } : null);

      if (!data.cached) {
        if (data.hasOpportunities) {
          decrementCredits();
        } else {
          showSearchFeedback({ kind: "empty" }, 5000);
        }
        refreshHistory();
      }

      const opportunities =
        typeof data.opportunityCount === "number"
          ? data.opportunityCount
          : countLeadOpportunities(found);
      if (insights.prime > 0) {
        showSearchFeedback(
          { kind: "found", count: opportunities, total: found.length },
          3500
        );
        setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 150);
      } else if (found.length > 0) {
        showSearchFeedback(
          { kind: "weak", prime: insights.prime, total: found.length },
          7000
        );
      }
      finish(null);
    } catch (err: any) {
      setError(err.message);
      finish(err.message);
    } finally {
      inFlightSearch = null;
      setLoading(false);
    }
  };

  const copyAndAction = (
    text: string,
    phone: string | null,
    action: "whatsapp" | "call" | "copy"
  ) => {
    navigator.clipboard.writeText(text);
    if (phone) {
      const cleanPhone = phone.replace(/[^0-9+]/g, "");
      if (action === "whatsapp") {
        window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(text)}`, "_blank");
      } else if (action === "call") {
        window.location.href = `tel:${cleanPhone}`;
      }
    }
  };

  const nichePicker = usePickerWheel({
    pool: VALIDATED_NICHES,
    exclude: customNiche || (niche !== "custom" ? niche : undefined),
    onComplete: (picked) => {
      setNiche(picked);
      setCustomNiche("");
    },
  });

  const cityPicker = usePickerWheel({
    pool: RANDOM_CITIES,
    exclude: city,
    onComplete: (picked) => {
      setCity(picked);
      setCitySuggestions([]);
      setShowSuggestions(false);
    },
  });

  const handleCityChange = (value: string) => {
    setCity(value);
    setActiveSuggestion(-1);
    setShowSuggestions(true);
    autocompleteController.current?.abort();
    if (autocompleteTimer.current) clearTimeout(autocompleteTimer.current);
    if (value.length < 2) { setCitySuggestions([]); return; }
    const controller = new AbortController();
    autocompleteController.current = controller;
    autocompleteTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/autocomplete?input=${encodeURIComponent(value)}`, { signal: controller.signal });
        const data = await res.json();
        setCitySuggestions(data.suggestions ?? []);
      } catch {}
    }, 300);
  };

  const selectSuggestion = (s: string) => {
    setActiveSuggestion(-1);
    setCity(s);
    setCitySuggestions([]);
    setShowSuggestions(false);
    cityInputRef.current?.focus();
  };

  const removeFromHistory = (place: Place) => {
    if (!currentHistoryId) return;
    fetch(`/api/history/${currentHistoryId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: place.name, address: place.address }),
    }).catch(() => {});
  };

  const handleSaveLead = async (index: number, place: Place) => {
    // Hide optimistically; restore it if the portfolio is full (Go cap).
    setHiddenIndexes((prev) => [...prev, index]);
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: place.name,
          address: place.address,
          phone: place.phone,
          score: place.score,
          status: "PENDIENTE",
          notes: null,
          website: place.website ?? null,
          hasWebsite: place.has_website,
          hasWhatsapp: place.has_whatsapp,
          rating: place.rating ?? 0,
          reviewCount: place.user_ratings_total ?? 0,
          suggestedMessage: place.suggestedMessage,
          temperature: place.temperature,
          scoreLabel: place.scoreLabel,
          niche: lastSearchNiche || null,
          source: "search",
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 403 && data.error === "lead_cap") {
        setHiddenIndexes((prev) => prev.filter((i) => i !== index));
        setLeadCapBlocked(true);
        return;
      }
      if (!response.ok) {
        setHiddenIndexes((prev) => prev.filter((i) => i !== index));
        return;
      }
      window.dispatchEvent(new Event("huntly:leads"));
      removeFromHistory(place);
      const cap = data.cap as { open: number; limit: number } | undefined;
      if (cap && cap.limit > 0 && cap.open >= Math.ceil(cap.limit * 0.8)) {
        showAppToast({
          variant: "info",
          title: tPro("cap.count", { open: cap.open, limit: cap.limit }),
          subtitle: cap.open >= cap.limit ? tPro("cap.full") : tPro("cap.left", { count: cap.limit - cap.open }),
        });
      }
    } catch {
      setHiddenIndexes((prev) => prev.filter((i) => i !== index));
    }
  };

  const handleDismiss = (index: number, place: Place) => {
    setHiddenIndexes((prev) => [...prev, index]);
    removeFromHistory(place);
  };

  const toggleMessageExpand = (index: number) => {
    setExpandedMessageIndexes((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const renderOpeningMessage = (place: Place, index: number) => {
    const expanded = expandedMessageIndexes.includes(index);

    return (
      <div>
        <p className={`text-sm leading-relaxed text-ink-muted ${expanded ? "" : "line-clamp-2"}`}>
          {place.suggestedMessage}
        </p>
        <button
          type="button"
          onClick={() => toggleMessageExpand(index)}
          className="mt-2 text-xs font-medium text-accent-ink hover:text-ink transition-colors"
        >
          {expanded ? tResults("messageSeeLess") : tResults("messageSeeMore")}
        </button>
      </div>
    );
  };

  const renderPlaceCard = (place: Place, index: number) => {
    if (hiddenIndexes.includes(index)) return null;

    const primaryInsight = (place.scoreExplanation ?? "").split(" • ")[0];
    const showContact = (place.score >= 40 || !place.has_website) && place.phone;
    const expanded = expandedCardIndexes.includes(index);

    return (
      <motion.div
        key={index}
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className="group rounded-[24px] bg-surface px-5 py-5 shadow-panel ring-1 ring-line/50 transition-colors duration-150 hover:bg-surface-raised sm:px-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <h2
              className="min-w-0 text-lg font-medium leading-snug text-ink"
              title={place.name}
            >
              {place.name}
            </h2>
            <ScoreNote score={place.score} label={place.scoreLabel} />
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-ink-muted" title={place.address}>
              <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
              <span className="line-clamp-2">{place.address}</span>
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5"><Star className="h-3.5 w-3.5 text-ink-muted" /><strong className="font-medium text-ink">{place.rating}</strong> <span className="text-ink-muted">({place.user_ratings_total} {tResults("reviews")})</span></span>
              <span className={place.has_website ? "text-ink-muted" : "font-medium text-accent-ink"}>
                {place.has_website ? tResults("hasWeb") : tResults("noWeb")}
              </span>
              {place.phone && <span><span className="text-ink-faint">Tel. </span>{place.phone}</span>}
            </div>
            {primaryInsight && <p className="mt-3 max-w-3xl text-xs leading-relaxed text-ink-muted"><span className="mr-1.5 font-medium text-ink-muted">{tResults("whyOpportunity")}</span>{primaryInsight}</p>}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:max-w-[225px] lg:justify-end">
            {place.has_whatsapp && place.phone && <button type="button" onClick={() => {
              copyAndAction(place.suggestedMessage, place.phone, "whatsapp");
            }} className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-hover transition-colors">
              <MessageCircle className="h-3.5 w-3.5" />{tResults("waDirect")}
            </button>}
            {place.phone && <a href={`tel:${place.phone.replace(/[^0-9+]/g, "")}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-medium text-ink hover:border-accent hover:text-ink transition-colors">
              <Phone className="h-3.5 w-3.5" />{tResults("callDirect")}
            </a>}
            <button type="button" onClick={() => handleSaveLead(index, place)} className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-medium text-ink-muted hover:border-accent hover:text-ink transition-colors">
              <BookmarkPlus className="h-3.5 w-3.5" />{tResults("saveShort")}
            </button>
            <button type="button" onClick={() => setExpandedCardIndexes((prev) => expanded ? prev.filter((i) => i !== index) : [...prev, index])} aria-expanded={expanded} aria-label={expanded ? tResults("messageSeeLess") : tResults("details")} className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-xs font-medium text-ink-muted hover:text-ink transition-colors">
              <span>{tResults("details")}</span><ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-5">
            {showContact && <div className="mb-4 max-w-2xl">
              <p className="mb-2 text-[11px] font-medium text-ink-muted">{tResults("openingMessage")}</p>
              {renderOpeningMessage(place, index)}
            </div>}

            <div className="flex flex-wrap items-center gap-2">

              <CardIconAction
                label="Google Maps"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name + " " + place.address)}`}
              >
                <Map className="w-4 h-4" />
              </CardIconAction>
              <CardIconAction
                label={tResults("dismiss")}
                onClick={() => handleDismiss(index, place)}
                className="hover:text-danger"
              >
                <Trash2 className="w-4 h-4" />
              </CardIconAction>
            </div>
          </div>
        )}
      </motion.div>
    );
  };

  const contactableResults = results.filter(
    (p) =>
      p.phone &&
      (!p.business_status || p.business_status === "OPERATIONAL")
  );
  const primeOpportunities = contactableResults.filter((p) => p.score >= 50);
  const exploreOpportunities = contactableResults.filter(
    (p) => p.score >= 40 && p.score < 50
  );
  const withWebLeads = contactableResults.filter(
    (p) => p.has_website || p.score <= 10
  );

  const scrollToSearchForm = () => {
    mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const trySuggestedNiche = (picked: string) => {
    handleSearch(undefined, picked, city);
  };


  return (
    <div className="relative h-full">
      <AppToast
        toast={appToast}
        onDismiss={dismissAppToast}
        dismissLabel={tResults("toastDismiss")}
      />
      {leadCapBlocked && (
        <div className="huntly-portal fixed inset-x-4 bottom-24 z-50 mx-auto max-w-lg overflow-hidden rounded-[22px] shadow-float md:bottom-8">
          <UpgradePrompt trigger="lead_cap" onDismiss={() => setLeadCapBlocked(false)} />
        </div>
      )}
      <SearchFeedbackToast
        feedback={searchFeedback}
        onDismiss={dismissSearchFeedback}
        foundTitle={tResults("opportunitiesFound", {
          count: searchFeedback?.kind === "found" ? searchFeedback.count : 0,
        })}
        foundSub={
          searchFeedback?.kind === "found" &&
          searchFeedback.total != null &&
          searchFeedback.total > searchFeedback.count
            ? tResults("reviewResultsWithTotal", {
                count: searchFeedback.count,
                total: searchFeedback.total,
              })
            : tResults("reviewResults")
        }
        emptyTitle={tResults("noLeadsTitle")}
        emptySub={tResults("noLeadsSub")}
        weakTitle={tResults("weakToastTitle")}
        weakSub={tResults("weakToastSub")}
        dismissLabel={tResults("toastDismiss")}
      />

      {/* Map picker modal */}
      {showMapPicker && (
        <Suspense fallback={null}>
          <MapPickerModal
            onClose={() => setShowMapPicker(false)}
            onSelect={(city) => {
              setCity(city);
              setCitySuggestions([]);
              setShowSuggestions(false);
            }}
          />
        </Suspense>
      )}


      <AppPage
        scrollRef={mainRef}
        lowered={!hasSearched && !historyContext && !loading}
        title={<>{tw("heroLead")} <RotatingWord words={tw.raw("heroWords") as string[]} interval={2200} className="text-accent-ink" /><span className="block sm:inline"> {tw("heroTail")}</span></>}
        before={<>

          {/* Upgrade success banner */}
          <AnimatePresence>
            {showUpgradeBanner && (
              <motion.div
                initial={{ opacity: 0, y: -16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                className="mb-8 flex items-start justify-between gap-4 rounded-[24px] bg-accent-soft px-5 py-4"
              >
                <div className="flex items-center gap-3">
                  <PartyPopper className="w-5 h-5 text-accent-ink shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-ink">{tUpgrade("paymentReceived")}</p>
                    <p className="mt-0.5 text-xs text-accent-ink">{tUpgrade("fullAccess")}</p>
                  </div>
                </div>
                <button
                  aria-label={tResults("toastDismiss")} onClick={() => setShowUpgradeBanner(false)}
                  className="text-ink-muted hover:text-ink text-lg leading-none shrink-0"
                >
                  <X size={17} aria-hidden />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </>}
      >
        {!historyContext && (
          <section aria-label={tSearch("extractLeads")}>
            <div className="huntly-halo rounded-[30px]">
            <form onSubmit={handleSearch} className="rounded-[28px] bg-surface p-4 shadow-panel sm:p-5">
              <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end md:gap-3">
                <div className={searchSegment}>
                  <div className="mb-1.5 flex h-8 items-center justify-between gap-2 px-1">
                    <label htmlFor={customMode ? "search-custom-niche" : "search-niche"} className="text-sm text-ink">{tSearch("nicheLabel")}</label>
                    <div className="-mr-1 flex items-center">
                      {customMode && <SegmentTool label={tw("backToList")} onClick={() => { setCustomNiche(""); setNiche(VALIDATED_NICHES[0]); }}><ListIcon size={16} aria-hidden /></SegmentTool>}
                      <SegmentTool label={tSearch("randomNiche")} onClick={nichePicker.roll} disabled={loading || nichePicker.isActive}>
                        <Shuffle size={16} className={nichePicker.isActive ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden />
                      </SegmentTool>
                    </div>
                  </div>
                  <div className={searchBox}>
                  <Store className={searchBoxIcon} strokeWidth={1.75} aria-hidden />
                  <PickerWheelOverlay
                    phase={nichePicker.phase} wheelLabels={nichePicker.wheelLabels} wheelIndex={nichePicker.wheelIndex}
                    stepDurationMs={nichePicker.stepDurationMs} itemHeight={nichePicker.itemHeight} windowHeight={nichePicker.windowHeight}
                    visibleRows={nichePicker.visibleRows} fieldClassName={searchBareField}
                  >
                    {customMode ? (
                      <input id="search-custom-niche" name="customNiche" type="text" required maxLength={100} autoFocus={niche === "custom" && !customNiche}
                        placeholder={tSearch("customNichePlaceholder")} className={searchBareField}
                        value={customNiche} onChange={(event) => setCustomNiche(event.target.value)} />
                    ) : (
                      <select id="search-niche" name="niche" className={`${searchBareField} -ml-12 -mr-4 !h-14 !w-[calc(100%+4rem)] max-w-none cursor-pointer appearance-none !pl-12 !pr-11`} value={niche}
                        onChange={(event) => { setNiche(event.target.value); if (event.target.value !== "custom") setCustomNiche(""); }}>
                        {VALIDATED_NICHES.map((item) => <option key={item} value={item}>{item}</option>)}
                        <option value="custom">{tSearch("customNiche")}</option>
                      </select>
                    )}
                  </PickerWheelOverlay>
                  {!customMode && <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-muted" aria-hidden />}
                  </div>
                </div>

                <div className={`${searchSegment} relative`}>
                  <div className="mb-1.5 flex h-8 items-center justify-between gap-2 px-1">
                    <label htmlFor="search-city" className="text-sm text-ink">{tSearch("zoneLabel")}</label>
                    <div className="-mr-1 flex items-center">
                      <SegmentTool label={tSearch("mapPicker")} onClick={() => setShowMapPicker(true)} disabled={loading}><MapPinIcon size={16} aria-hidden /></SegmentTool>
                      <SegmentTool label={tSearch("randomZone")} onClick={cityPicker.roll} disabled={loading || cityPicker.isActive}>
                        <Shuffle size={16} className={cityPicker.isActive ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden />
                      </SegmentTool>
                    </div>
                  </div>
                  <div className={searchBox}>
                  <MapPin className={searchBoxIcon} strokeWidth={1.75} aria-hidden />
                  <PickerWheelOverlay
                    phase={cityPicker.phase} wheelLabels={cityPicker.wheelLabels} wheelIndex={cityPicker.wheelIndex}
                    stepDurationMs={cityPicker.stepDurationMs} itemHeight={cityPicker.itemHeight} windowHeight={cityPicker.windowHeight}
                    visibleRows={cityPicker.visibleRows} fieldClassName={searchBareField}
                  >
                    <input ref={cityInputRef} id="search-city" name="city" type="text" required maxLength={200}
                      placeholder={tSearch("cityPlaceholder")} className={searchBareField} value={city}
                      onChange={(event) => handleCityChange(event.target.value)} onFocus={() => citySuggestions.length > 0 && setShowSuggestions(true)}
                      autoComplete="off" role="combobox" aria-autocomplete="list" aria-expanded={showSuggestions && citySuggestions.length > 0}
                      aria-controls="search-city-suggestions" aria-activedescendant={activeSuggestion >= 0 ? `search-city-option-${activeSuggestion}` : undefined}
                      onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing) return;
                        if (event.key === "Escape") { setShowSuggestions(false); setActiveSuggestion(-1); }
                        if (citySuggestions.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                          event.preventDefault();
                          setShowSuggestions(true);
                          setActiveSuggestion((index) => (index + (event.key === "ArrowDown" ? 1 : -1) + citySuggestions.length) % citySuggestions.length);
                        }
                        if (event.key === "Enter" && showSuggestions && activeSuggestion >= 0) {
                          event.preventDefault();
                          selectSuggestion(citySuggestions[activeSuggestion]);
                        }
                      }} />
                  </PickerWheelOverlay>
                  </div>
                  {showSuggestions && citySuggestions.length > 0 && <ul id="search-city-suggestions" role="listbox" aria-label={tw("citySuggestions")}
                    className="absolute inset-x-0 top-full z-30 mt-2 max-h-72 overflow-y-auto rounded-[20px] bg-surface-raised p-1.5 shadow-float ring-1 ring-line/70">
                    {citySuggestions.map((suggestion, index) => <li key={suggestion} id={`search-city-option-${index}`} role="option"
                      aria-selected={activeSuggestion === index} onMouseDown={(event) => { event.preventDefault(); selectSuggestion(suggestion); }}
                      className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-[14px] px-3 text-[15px] text-ink hover:bg-line ${activeSuggestion === index ? "bg-line" : ""}`}>
                      <MapPin size={15} className="shrink-0 text-ink-muted" aria-hidden />{suggestion}
                    </li>)}
                  </ul>}
                </div>

                <button type="submit" disabled={loading || cityPicker.isActive || nichePicker.isActive}
                  className="huntly-sheen group relative inline-flex min-h-14 items-center justify-center overflow-hidden rounded-[16px] bg-accent px-8 text-base font-medium text-on-accent transition-[background-color,transform] duration-150 hover:bg-accent-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60">
                  <span className="relative z-[1] inline-flex items-center gap-2">
                    {loading ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Search size={18} className="transition-transform duration-200 group-hover:-rotate-12 group-hover:scale-110" aria-hidden />}
                    {tSearch(loading ? "scanning" : "searchShort")}
                  </span>
                </button>
              </div>
            </form>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-2 text-sm text-ink-muted">
              <span className="tabular-nums" title={tw("costHint")}>{tw("allowance", { count: (credits ?? 0) + bonusTokens })}</span>
              {credits !== null && credits + bonusTokens === 0 && (
                <Link href={`/${locale}/pricing?from=search_limit`} className="inline-flex min-h-10 items-center gap-1 text-accent-ink hover:text-ink">{tw("comparePlans")}<ArrowRight size={15} aria-hidden /></Link>
              )}
            </div>
          </section>
        )}

        {error && (
          <div role="alert" className="rounded-[24px] bg-danger/10 p-5 text-sm text-danger">{error}</div>
        )}


        {!loading && !error && results.length === 0 && hasSearched && !historyContext && (
          <div className={`${appPanel} p-8 text-center`}>
            <p className="font-display text-xl font-medium text-ink">{tResults("noResultsTitle")}</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">{tResults("noResultsTip")}</p>
          </div>
        )}

        {historyContext && results.length > 0 && (
          <div className={`${appPanel} flex flex-wrap items-center justify-between gap-4 px-6 py-5`}>
            <div className="min-w-0">
              <p className="truncate text-[17px] text-ink">{tw("replayContext", { niche: historyContext.niche, city: historyContext.city })}</p>
              <p className="mt-0.5 text-sm text-ink-muted">{tw("replayHint", { when: timeAgo(historyContext.createdAt) })}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setResults([]); setMoreQuery(null);
                setHistoryContext(null);
                setHasSearched(false);
                setCurrentHistoryId(null);
                mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className={quoteSecondary}
            >
              {tHistory("newSearch").replace(/^←\s*/, "")}
            </button>
          </div>
        )}

        {loading && (
          <div className="space-y-2" role="status" aria-label={tSearch("scanning")}>
            {[0, 1, 2].map((key) => <div key={key} className="h-32 animate-pulse rounded-[24px] bg-surface motion-reduce:animate-none" />)}
          </div>
        )}

        {resultInsights && resultInsights.prime === 0 && results.length > 0 && (
          <SearchResultsGuidance
            insights={resultInsights}
            city={city}
            suggestions={suggestedNiches}
            onTryNiche={trySuggestedNiche}
            onEditSearch={scrollToSearchForm}
            title={tResults("weakResultsTitle")}
            body={tResults("weakResultsBody", {
              total: resultInsights.total,
              withWeb: resultInsights.withWeb,
              noPhone: resultInsights.noPhone,
              inactive: resultInsights.inactive,
            })}
            exploreNote={resultInsights.explore > 0 ? tResults("weakResultsExplore", { count: resultInsights.explore }) : ""}
            suggestionsTitle={tResults("suggestNichesTitle")}
            sameCityLabel={tResults("suggestSameCity")}
            changeZoneLabel={tResults("changeZone")}
          />
        )}

        {primeOpportunities.length > 0 && (
          <div ref={resultsRef} className="scroll-mt-6">
            <AppSection
              labelledBy="search-prime"
              title={<><span className="tabular-nums text-accent-ink">{primeOpportunities.filter((p) => !hiddenIndexes.includes(results.indexOf(p))).length}</span> {tResults("salesOpportunities")}</>}
              hint={tw("primeHint")}
            >
              <div className="space-y-2">
                {primeOpportunities.map((place) => renderPlaceCard(place, results.indexOf(place)))}
              </div>
            </AppSection>
          </div>
        )}

        {exploreOpportunities.length > 0 && (
          <AppSection labelledBy="search-explore" title={tResults("exploreOpportunities")} hint={tw("exploreHint")}>
            <div className="space-y-2">
              {exploreOpportunities.map((place) => renderPlaceCard(place, results.indexOf(place)))}
            </div>
          </AppSection>
        )}

        {withWebLeads.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowWithWebLeads((v) => !v)}
              aria-expanded={showWithWebLeads}
              className={`${appRow} flex min-h-12 w-full items-center justify-center gap-2 text-sm text-ink-muted hover:text-ink`}
            >
              {showWithWebLeads ? tResults("hideWithWeb") : tResults("withWebSection", { count: withWebLeads.length })}
              <ChevronDown className={`h-4 w-4 transition-transform duration-150 ${showWithWebLeads ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {showWithWebLeads && (
              <div className="mt-2 space-y-2 opacity-80">
                {withWebLeads.map((place) => renderPlaceCard(place, results.indexOf(place)))}
              </div>
            )}
          </div>
        )}

        {moreQuery && results.length > 0 && (
          <div className="flex justify-center">
            <button type="button" onClick={loadMoreResults} disabled={loadingMore} className={quoteSecondary}>
              {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              {loadingMore ? tResults("loadingMore") : tResults("loadMore")}
            </button>
          </div>
        )}
      </AppPage>

      {!hasSearched && !historyContext && !loading && recentSearches.length > 0 && (
        <nav aria-label={tw("recentTitle")} className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
          <div className="pointer-events-auto flex max-w-full items-center gap-1 overflow-x-auto rounded-full bg-surface-raised/90 p-1 shadow-float ring-1 ring-line/60 backdrop-blur [scrollbar-width:none]">
            <span className="flex shrink-0 items-center gap-1.5 pl-3 pr-1 text-[13px] text-ink-muted"><Clock size={14} aria-hidden />{tw("recentShort")}</span>
            {recentSearches.slice(0, 4).map((item) => (
              <button key={item.id} type="button" onClick={() => setPendingHistoryId(item.id)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] text-ink transition-colors duration-150 hover:bg-line">
                {item.niche}<span className="text-ink-muted">{item.city.split(",")[0]}</span>
              </button>
            ))}
            <Link href={`/${locale}/history`} aria-label={tw("seeAll")} title={tw("seeAll")}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-line hover:text-ink">
              <ArrowRight size={15} aria-hidden />
            </Link>
          </div>
        </nav>
      )}
    </div>
  );
}

"use client";

import { useState, useEffect, useRef, lazy, Suspense, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import ScoreNote from "@/components/ScoreNote";
import {
  MapPin, Star, Sparkles, Phone, MessageCircle,
  Search, Clock, PartyPopper, Map, MapPin as MapPinIcon, X,
  BookmarkPlus, Trash2, ChevronDown,
} from "lucide-react";
import { usePickerWheel, RadarPickButton, PickerWheelOverlay } from "@/components/gacha";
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
import { motion, AnimatePresence } from "framer-motion";
import { useTranslations, useLocale } from "next-intl";
import type { Place } from "@/types";
import { useSidebar } from "../SidebarContext";
import CITIES, { CITIES_EN } from "@/lib/cities";
import { countLeadOpportunities } from "@/lib/count-opportunities";
import { demoMapForPlaces } from "@/lib/demo-keys";
import { useUserDemosByKey } from "@/hooks/useUserDemosByKey";

const MapPickerModal = lazy(() => import("@/components/MapPickerModal"));

const searchFieldClass =
  "w-full bg-black/30 border border-neutral-800/80 text-slate-100 rounded-xl px-4 py-3 text-sm font-medium placeholder:text-slate-600 focus:outline-none focus:border-indigo-500/45 focus:shadow-[0_0_14px_rgba(99,102,241,0.12)] transition-all";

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
    "inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-neutral-800 px-3 text-xs font-medium text-zinc-400 hover:border-neutral-600 hover:text-white transition-colors";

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

interface PaywallStats {
  noWebsiteFound: number;
  contactableLeads: number;
  whatsappCount: number;
  searchesThisMonth: number;
  totalSearches: number;
}

import { PAID_PLANS, PLANS, TRIAL_DAYS, pricePerMonth, type BillingInterval, type PlanKey } from "@/lib/plans";
import BillingToggle from "@/components/pricing/BillingToggle";

function PaywallModal({ onClose, source = "default" }: { onClose: () => void; source?: "default" | "message" }) {
  const t = useTranslations("planCards");
  const tf = useTranslations("appPricing.plans");
  const tErr = useTranslations("appPricing");
  const { trial } = useSidebar();
  const [interval, setBilling] = useState<BillingInterval>("monthly");
  const [selected, setSelected] = useState<PlanKey>("pro");
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function startCheckout() {
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey: selected, interval, source: source === "message" ? "paywall_message" : "paywall_search" }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else { setLoading(false); setFailed(true); }
    } catch {
      setLoading(false);
      setFailed(true);
    }
  }

  const amount = interval === "annual" ? PLANS[selected].priceAnnual * 12 : PLANS[selected].priceMonthly;

  return (
    <div>
      <h2 className="pr-8 font-display text-[26px] font-medium leading-tight text-ink">
        {source === "message" ? t("paywallMessageTitle") : trial.eligible ? t("paywallTitle", { days: TRIAL_DAYS }) : t("paywallTitleNoTrial")}
      </h2>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{t("paywallBody")}</p>

      <BillingToggle value={interval} onChange={setBilling} tone="canvas" className="mt-5" />

      <div role="radiogroup" aria-label={t("choosePlan")} className="mt-4 space-y-2">
        {PAID_PLANS.map((key) => {
          const active = selected === key;
          const first = (tf.raw(`${key}.features`) as string[])[0];
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setSelected(key)}
              className={`flex w-full items-center gap-4 rounded-[20px] px-4 py-3.5 text-left transition-colors duration-150 ${active ? "bg-accent-soft" : "bg-canvas hover:bg-surface-raised"}`}
            >
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${active ? "border-accent" : "border-line"}`} aria-hidden>
                {active && <span className="h-2.5 w-2.5 rounded-full bg-accent" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 text-[15px] text-ink">
                  {PLANS[key].displayName}
                  {key === "pro" && <span className="text-xs text-accent-ink">{t("popular")}</span>}
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-ink-muted">{first}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="font-display text-xl font-medium tabular-nums text-ink">${pricePerMonth(key, interval)}</span>
                <span className="text-[13px] text-ink-muted">{t("perMonth")}</span>
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={startCheckout}
        disabled={loading}
        data-ml-goal="checkout_click"
        data-ml-goal-plan={selected}
        className="group mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-accent px-6 text-[15px] font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover disabled:opacity-60"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : (
          <>
            {trial.eligible ? t("ctaTrial", { days: TRIAL_DAYS }) : t("continueWith", { plan: PLANS[selected].displayName })}
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.75} />
          </>
        )}
      </button>
      {failed && <p role="alert" className="mt-2 text-center text-sm text-danger">{tErr("error")}</p>}
      {trial.eligible && <p className="mt-3 text-center text-[13px] leading-relaxed text-ink-faint">{t("todayPay", { day: TRIAL_DAYS + 1, amount })}</p>}

      <div className="mt-4 text-center">
        <Link href="/pricing" onClick={onClose} className="text-sm text-ink-muted transition-colors duration-150 hover:text-ink">
          {t("viewAll")}
        </Link>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const t = useTranslations("dashboard");
  const tResults = useTranslations("dashboard.results");
  const tSearch = useTranslations("dashboard.search");
  const tUpgrade = useTranslations("dashboard.upgrade");
  const tHistory = useTranslations("dashboard.history");
  const tDemoQuota = useTranslations("demosQuota");
  const { toast: demoToast, show: showDemoToast, dismiss: dismissDemoToast } = useTimedToast();
  const timeAgo = useTimeAgo();
  const locale = useLocale();

  const VALIDATED_NICHES = t.raw("niches") as string[];
  const RANDOM_CITIES = locale === "en" ? CITIES_EN : CITIES;

  const {
    credits,
    plan,
    decrementCredits,
    refreshHistory,
    pendingHistoryId,
    setPendingHistoryId,
    newSearchVersion,
    refreshDemoQuota,
    demoQuota,
  } = useSidebar();

  const searchParams = useSearchParams();
  const justUpgraded = searchParams.get("upgraded") === "1";
  const prefilledNiche = searchParams.get("niche");
  const prefilledCity = searchParams.get("city");
  const [showUpgradeBanner, setShowUpgradeBanner] = useState(justUpgraded);
  const [upgradedPlan, setUpgradedPlan] = useState<string | null>(null);

  // Poll /api/credits every 2s until plan changes (max 15s) after upgrade
  const { credits: sidebarCredits, plan: sidebarPlan } = useSidebar();
  useEffect(() => {
    if (!justUpgraded) return;
    let attempts = 0;
    const interval = setInterval(async () => {
      attempts++;
      try {
        const res = await fetch("/api/credits");
        const data = await res.json();
        if (data.plan && data.plan !== "free") {
          setUpgradedPlan(data.plan);
          clearInterval(interval);
          if (typeof window !== "undefined" && (window as any).gtag) {
            (window as any).gtag("event", "conversion", {
              send_to: "AW-18141614708/yajWCMu8sqgcEPSkzMpD",
              transaction_id: "",
            });
          }
        }
      } catch {}
      if (attempts >= 8) clearInterval(interval);
    }, 2000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [niche, setNiche] = useState(VALIDATED_NICHES[0]);
  const [customNiche, setCustomNiche] = useState("");
  const [city, setCity] = useState("");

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
  const [hasSearched, setHasSearched] = useState(false);
  const autocompleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cityInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Place[]>([]);
  const [hiddenIndexes, setHiddenIndexes] = useState<number[]>([]);
  const [leadCapBlocked, setLeadCapBlocked] = useState(false);
  const tPro = useTranslations("crmPro");
  const [expandedMessageIndexes, setExpandedMessageIndexes] = useState<number[]>([]);
  const [expandedCardIndexes, setExpandedCardIndexes] = useState<number[]>([]);
  const [searchFeedback, setSearchFeedback] = useState<SearchFeedback | null>(null);
  const [resultInsights, setResultInsights] = useState<SearchResultInsights | null>(null);
  const [suggestedNiches, setSuggestedNiches] = useState<string[]>([]);
  const [lastSearchNiche, setLastSearchNiche] = useState("");
  const [showWithWebLeads, setShowWithWebLeads] = useState(false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [historyContext, setHistoryContext] = useState<{ niche: string; city: string; createdAt: string } | null>(null);
  const [currentHistoryId, setCurrentHistoryId] = useState<string | null>(null);

  const resultsRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);

  // Map picker
  const [showMapPicker, setShowMapPicker] = useState(false);

  // Paywall modal
  const [showPaywallModal, setShowPaywallModal] = useState(false);
  const [paywallSource, setPaywallSource] = useState<"default" | "message">("default");
  const [fakeLoading, setFakeLoading] = useState(false);

  // Demo state per card: index → slug | "loading" | "copied"
  const [demoMap, setDemoMap] = useState<Record<number, string | "loading" | "copied">>({});
  const { byKey: demosByKey, getSlug: getDemoSlug, rememberSlug: rememberDemoSlug, reload: reloadDemos } =
    useUserDemosByKey(plan !== "free");

  useEffect(() => {
    if (plan !== "free") reloadDemos().then(() => refreshDemoQuota());
  }, [plan, reloadDemos, refreshDemoQuota]);

  useEffect(() => {
    if (!results.length) return;
    setDemoMap((prev) => {
      const prefilled = demoMapForPlaces(results, demosByKey);
      const next = { ...prev };
      for (const [idx, slug] of Object.entries(prefilled)) {
        const i = Number(idx);
        const cur = next[i];
        if (!cur || cur === "loading") next[i] = slug;
      }
      return next;
    });
  }, [results, demosByKey]);

  const formatQuotaReset = (periodEndIso: string) =>
    new Date(periodEndIso).toLocaleDateString(locale === "en" ? "en-US" : "es-ES", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });

  const handleCreateDemo = async (index: number, place: Place) => {
    const current = demoMap[index];
    if (current === "loading") return;

    const knownSlug =
      typeof current === "string" && current !== "loading" && current !== "copied"
        ? current
        : getDemoSlug(place.name, place.address);

    if (knownSlug) {
      const url = `${window.location.origin}/demo/${knownSlug}`;
      await navigator.clipboard.writeText(url);
      setDemoMap((prev) => ({ ...prev, [index]: "copied" }));
      setTimeout(() => setDemoMap((prev) => ({ ...prev, [index]: knownSlug })), 2000);
      return;
    }

    setDemoMap(prev => ({ ...prev, [index]: "loading" }));
    try {
      const res = await fetch("/api/demos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: place.name,
          address: place.address,
          phone: place.phone ?? null,
          rating: place.rating ?? 0,
          reviewCount: place.user_ratings_total ?? 0,
          hasWhatsapp: place.has_whatsapp,
          website: place.website ?? null,
          niche: customNiche || niche,
          city,
          placeId: place.place_id ?? null,
          googleMapsUri: place.google_maps_uri ?? null,
          photoNames: place.photo_names ?? [],
          openingHours: place.opening_hours ?? null,
          locale: locale === "en" ? "en" : "es",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.error === "demo_limit_reached") {
          const reset = data.periodEnd ? formatQuotaReset(data.periodEnd) : "";
          showDemoToast({
            variant: "warning",
            title: tDemoQuota("limitReachedTitle"),
            subtitle: tDemoQuota("limitReachedSub", {
              limit: data.limit ?? demoQuota?.limit ?? 10,
              date: reset,
            }),
          });
        }
        throw new Error(data.error);
      }
      const url = `${window.location.origin}/demo/${data.slug}`;
      if (data.existing) {
        await navigator.clipboard.writeText(url);
        setDemoMap((prev) => ({ ...prev, [index]: "copied" }));
        showDemoToast({
          variant: "success",
          title: tDemoQuota("existingTitle"),
          subtitle: tDemoQuota("existingSub"),
        });
        setTimeout(() => {
          setDemoMap((prev) => ({ ...prev, [index]: data.slug }));
        }, 2000);
      } else {
        setDemoMap((prev) => ({ ...prev, [index]: data.slug }));
      }
      rememberDemoSlug(place.name, place.address, data.slug);
      refreshDemoQuota();
    } catch {
      setDemoMap((prev) => {
        const next = { ...prev };
        delete next[index];
        return next;
      });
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

  const triggerPaywall = (source: "default" | "message" = "default") => {
    setPaywallSource(source);
    if (source === "message") {
      // Immediate open — the user already sees the lead, no need for fake loading
      setShowPaywallModal(true);
      fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event: "paywall_viewed", properties: { source: "message_lock" } }),
      }).catch(() => {});
    } else {
      setFakeLoading(true);
      setTimeout(() => {
        setFakeLoading(false);
        setShowPaywallModal(true);
        fetch("/api/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ event: "paywall_viewed", properties: { source: "dashboard_button" } }),
        }).catch(() => {});
      }, 1500);
    }
  };


  // Watch for new search signal from sidebar button
  const prevNewSearchVersion = useRef(0);
  useEffect(() => {
    if (newSearchVersion > prevNewSearchVersion.current) {
      prevNewSearchVersion.current = newSearchVersion;
      setResults([]);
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
    setResults([]);
    setHiddenIndexes([]);
    setExpandedMessageIndexes([]);

    fetch(`/api/history/${id}`)
      .then((r) => r.json())
      .then((data) => {
        const found = data.results ?? [];
        setDemoMap(demoMapForPlaces(found, demosByKey));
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

    const finalNiche = overrideNiche ?? (customNiche || niche);
    const finalCity = overrideCity ?? city;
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
    setResults([]);
    setDemoMap({});
    setHiddenIndexes([]);
    setExpandedMessageIndexes([]);
    setHistoryContext(null);
    setHasSearched(true);
    dismissSearchFeedback();
    setResultInsights(null);
    setSuggestedNiches([]);
    setShowWithWebLeads(false);
    setLastSearchNiche(finalNiche);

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
      setDemoMap(demoMapForPlaces(found, demosByKey));
      setResults(found);
      const insights = analyzeSearchResults(found);
      setResultInsights(insights);
      setSuggestedNiches(suggestAlternateNiches(finalNiche, VALIDATED_NICHES));
      setCurrentHistoryId(data.historyId ?? null);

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
    } catch (err: any) {
      setError(err.message);
    } finally {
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
    setShowSuggestions(true);
    if (autocompleteTimer.current) clearTimeout(autocompleteTimer.current);
    if (value.length < 2) { setCitySuggestions([]); return; }
    autocompleteTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/autocomplete?input=${encodeURIComponent(value)}`);
        const data = await res.json();
        setCitySuggestions(data.suggestions ?? []);
      } catch {}
    }, 300);
  };

  const selectSuggestion = (s: string) => {
    setCity(s);
    setCitySuggestions([]);
    setShowSuggestions(false);
    cityInputRef.current?.blur();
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
      removeFromHistory(place);
      const cap = data.cap as { open: number; limit: number } | undefined;
      if (cap && cap.limit > 0 && cap.open >= Math.ceil(cap.limit * 0.8)) {
        showDemoToast({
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

    if (plan === "free") {
      return (
        <button
          type="button"
          onClick={() => triggerPaywall("message")}
          className="w-full text-left text-sm text-indigo-300 hover:text-white transition-colors"
        >
          {tResults("messageUnlock")}
        </button>
      );
    }

    return (
      <div>
        <p className={`text-sm leading-relaxed text-zinc-300 ${expanded ? "" : "line-clamp-2"}`}>
          {place.suggestedMessage}
        </p>
        <button
          type="button"
          onClick={() => toggleMessageExpand(index)}
          className="mt-2 text-xs font-medium text-indigo-300 hover:text-white transition-colors"
        >
          {expanded ? tResults("messageSeeLess") : tResults("messageSeeMore")}
        </button>
      </div>
    );
  };

  const renderPlaceCard = (place: Place, index: number, isTop: boolean, animDelay: number) => {
    if (hiddenIndexes.includes(index)) return null;

    const primaryInsight = place.scoreExplanation.split(" • ")[0];
    const showContact = (place.score >= 40 || !place.has_website) && place.phone;
    const expanded = expandedCardIndexes.includes(index);

    return (
      <motion.div
        key={index}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, delay: Math.min(animDelay, 0.24), ease: "easeOut" }}
        className="group rounded-lg border border-neutral-800 bg-[#141719] px-4 py-4 transition-colors hover:border-neutral-700 sm:px-5 sm:py-5"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between lg:gap-6">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            {isTop && index < 5 && (
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-600">
                {String(index + 1).padStart(2, "0")}
              </span>
            )}
            <h2
              className="min-w-0 text-base font-semibold leading-snug text-zinc-100"
              title={place.name}
            >
              {place.name}
            </h2>
            <ScoreNote score={place.score} label={place.scoreLabel} />
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-xs leading-relaxed text-zinc-500" title={place.address}>
              <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
              <span className="line-clamp-2">{place.address}</span>
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5"><Star className="h-3.5 w-3.5 text-zinc-500" /><strong className="font-medium text-zinc-200">{place.rating}</strong> <span className="text-zinc-500">({place.user_ratings_total} {tResults("reviews")})</span></span>
              <span className={place.has_website ? "text-zinc-500" : "font-medium text-indigo-300"}>
                {place.has_website ? tResults("hasWeb") : tResults("noWeb")}
              </span>
              {place.phone && <span><span className="text-zinc-600">Tel. </span>{place.phone}</span>}
            </div>
            {primaryInsight && <p className="mt-3 max-w-3xl border-l-2 border-indigo-500/60 pl-3 text-xs leading-relaxed text-zinc-300"><span className="mr-1.5 font-medium text-zinc-500">{tResults("whyOpportunity")}</span>{primaryInsight}</p>}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2 lg:max-w-[225px] lg:justify-end">
            {place.has_whatsapp && place.phone && <button type="button" onClick={() => {
              if (plan === "free") window.open(`https://wa.me/${place.phone!.replace(/[^0-9+]/g, "")}`, "_blank");
              else copyAndAction(place.suggestedMessage, place.phone, "whatsapp");
            }} className="inline-flex h-9 items-center gap-1.5 rounded-md bg-indigo-500 px-3 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors">
              <MessageCircle className="h-3.5 w-3.5" />{tResults("waDirect")}
            </button>}
            {place.phone && <a href={`tel:${place.phone.replace(/[^0-9+]/g, "")}`} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-neutral-700 px-3 text-xs font-medium text-zinc-200 hover:border-neutral-500 hover:text-white transition-colors">
              <Phone className="h-3.5 w-3.5" />{tResults("callDirect")}
            </a>}
            <button type="button" onClick={() => plan === "free" ? triggerPaywall("message") : handleSaveLead(index, place)} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-neutral-700 px-3 text-xs font-medium text-zinc-300 hover:border-neutral-500 hover:text-white transition-colors">
              <BookmarkPlus className="h-3.5 w-3.5" />{tResults("saveShort")}
            </button>
            <button type="button" onClick={() => setExpandedCardIndexes((prev) => expanded ? prev.filter((i) => i !== index) : [...prev, index])} aria-expanded={expanded} aria-label={expanded ? tResults("messageSeeLess") : tResults("details")} className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors">
              <span>{tResults("details")}</span><ChevronDown className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
            </button>
          </div>
        </div>

        {expanded && (
          <div className="mt-4 border-t border-neutral-800 pt-4 sm:pl-[30px]">
            {showContact && <div className="mb-4 max-w-2xl">
              <p className="mb-2 text-[11px] font-medium text-zinc-500">{tResults("openingMessage")}</p>
              {renderOpeningMessage(place, index)}
            </div>}

            <div className="flex flex-wrap items-center gap-2 border-t border-neutral-800 pt-3">
              {/* Demo button */}
              {plan !== "free" ? (() => {
                const demoState = demoMap[index];
                const slug = typeof demoState === "string" && demoState !== "loading" && demoState !== "copied" ? demoState : null;
                return (
                  <div className="flex items-center gap-1">
                    <CardIconAction
                      label={
                        demoState === "copied"
                          ? tResults("demoCopied")
                          : slug
                            ? tResults("demoCopyLink")
                            : demoState === "loading"
                              ? tResults("demoGenerating")
                              : tResults("demoCreate")
                      }
                      onClick={() => handleCreateDemo(index, place)}
                      className={slug || demoState === "copied" ? "text-indigo-300" : ""}
                    >
                      {demoState === "loading" ? (
                        <div className="w-4 h-4 border-2 border-zinc-600 border-t-indigo-400 rounded-full animate-spin" />
                      ) : demoState === "copied" ? (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="w-4 h-4 text-emerald-400"><path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" /></svg>
                      ) : (
                        <Sparkles className="w-4 h-4" />
                      )}
                    </CardIconAction>
                    {slug && (
                      <a
                        href={`/demo/${slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={tResults("demoOpen")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-neutral-800 px-3 text-xs font-medium text-indigo-300 hover:border-neutral-600 hover:text-white transition-colors"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" /></svg>
                        {tResults("demoOpen")}
                      </a>
                    )}
                  </div>
                );
              })() : (
                <CardIconAction
                  label="Demo (plan Go)"
                  onClick={() => triggerPaywall("message")}
                  className="text-zinc-500"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4"><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg>
                </CardIconAction>
              )}

              <CardIconAction
                label="Google Maps"
                href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name + " " + place.address)}`}
              >
                <Map className="w-4 h-4" />
              </CardIconAction>
              <CardIconAction
                label={tResults("dismiss")}
                onClick={() => handleDismiss(index, place)}
                className="hover:text-red-300"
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

  const showFoundGlow = searchFeedback?.kind === "found";

  return (
    <div className="h-full flex flex-col">
      <AppToast
        toast={demoToast}
        onDismiss={dismissDemoToast}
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

      {/* Paywall modal */}
      <AnimatePresence>
        {showPaywallModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 sm:items-center sm:p-4"
            onClick={(e) => { if (e.target === e.currentTarget) setShowPaywallModal(false); }}
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              role="dialog"
              aria-modal="true"
              className="huntly-portal relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-[28px] bg-surface p-6 shadow-float sm:p-7"
            >
              <button
                type="button"
                onClick={() => setShowPaywallModal(false)}
                aria-label={tResults("toastDismiss")}
                className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-surface-raised hover:text-ink"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
              <PaywallModal onClose={() => setShowPaywallModal(false)} source={paywallSource} />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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


      <div
        ref={mainRef}
        className="flex-1 overflow-y-auto"
      >
        <main className="max-w-6xl mx-auto w-full px-5 sm:px-8 md:px-10 py-6 md:py-9 pb-24">

          {/* Upgrade success banner */}
          <AnimatePresence>
            {showUpgradeBanner && (
              <motion.div
                initial={{ opacity: 0, y: -16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -16 }}
                className="mb-8 flex items-start justify-between gap-4 rounded-2xl border border-indigo-500/30 bg-indigo-500/10 px-5 py-4"
              >
                <div className="flex items-center gap-3">
                  <PartyPopper className="w-5 h-5 text-indigo-400 shrink-0" />
                  <div>
                    {upgradedPlan ? (
                      <>
                        <p className="text-sm font-bold text-white">
                          {tUpgrade("planActivated", { plan: upgradedPlan })}
                        </p>
                        <p className="text-xs text-indigo-300 mt-0.5">
                          {tUpgrade("fullAccess")}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-bold text-white">{tUpgrade("paymentReceived")}</p>
                        <p className="text-xs text-indigo-300 mt-0.5">
                          {tUpgrade("activating")}
                        </p>
                      </>
                    )}
                  </div>
                </div>
                <button
                  onClick={() => setShowUpgradeBanner(false)}
                  className="text-zinc-500 hover:text-white text-lg leading-none shrink-0"
                >
                  ×
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Search form — hidden when viewing history */}
          {!historyContext && (
            <motion.div
              animate={
                loading
                  ? { boxShadow: "0 0 32px rgba(99,102,241,0.14)" }
                  : showFoundGlow
                  ? { boxShadow: "0 0 32px rgba(16,185,129,0.12)" }
                  : { boxShadow: "0 0 24px rgba(99,102,241,0.06)" }
              }
              transition={{ duration: 0.4 }}
              className={`relative overflow-hidden rounded-2xl border backdrop-blur-xl mb-10 z-10 ${
                loading
                  ? "border-indigo-500/35 bg-neutral-900/50"
                  : showFoundGlow
                  ? "border-emerald-500/30 bg-neutral-900/50"
                  : "border-neutral-800/70 bg-neutral-900/35"
              }`}
            >
              <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-indigo-500/60 to-transparent" />

              <div className="p-6 md:p-7">
                <div className="flex items-center gap-2.5 mb-6">
                  <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/20 flex items-center justify-center">
                    <Search className="w-4 h-4 text-indigo-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{tSearch("extractLeads")}</p>
                    {credits !== null && credits > 0 && (
                      <p className="text-xs text-slate-500">
                        {tSearch("remaining", { count: credits })}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid md:grid-cols-2 gap-5 md:gap-6">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-slate-500">
                        {tSearch("nicheLabel")}
                      </label>
                      <RadarPickButton
                        label={tSearch("randomNiche")}
                        phase={nichePicker.phase}
                        onClick={nichePicker.roll}
                        disabled={nichePicker.isActive}
                      />
                    </div>
                    <PickerWheelOverlay
                      phase={nichePicker.phase}
                      wheelLabels={nichePicker.wheelLabels}
                      wheelIndex={nichePicker.wheelIndex}
                      stepDurationMs={nichePicker.stepDurationMs}
                      itemHeight={nichePicker.itemHeight}
                      windowHeight={nichePicker.windowHeight}
                      visibleRows={nichePicker.visibleRows}
                      fieldClassName={`${searchFieldClass} appearance-none cursor-pointer`}
                    >
                      <select
                        className={`${searchFieldClass} appearance-none cursor-pointer`}
                        value={customNiche ? "custom" : niche}
                        onChange={(e) => {
                          if (e.target.value !== "custom") {
                            setNiche(e.target.value);
                            setCustomNiche("");
                          } else {
                            setNiche("custom");
                          }
                        }}
                      >
                        {VALIDATED_NICHES.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                        <option value="custom">{tSearch("customNiche")}</option>
                      </select>
                    </PickerWheelOverlay>
                    {(customNiche !== "" || niche === "custom") && (
                      <input
                        type="text"
                        autoFocus
                        placeholder={tSearch("customNichePlaceholder")}
                        className={`${searchFieldClass} mt-2.5 border-indigo-500/30`}
                        value={customNiche}
                        onChange={(e) => setCustomNiche(e.target.value)}
                      />
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-xs font-semibold text-slate-500">
                        {tSearch("zoneLabel")}
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowMapPicker(true)}
                          className="text-[11px] font-medium text-indigo-400 hover:text-indigo-300 flex items-center gap-1 transition-colors"
                        >
                          <MapPinIcon className="w-3 h-3" />
                          {tSearch("mapPicker")}
                        </button>
                        <RadarPickButton
                          label={tSearch("randomZone")}
                          phase={cityPicker.phase}
                          onClick={cityPicker.roll}
                          disabled={cityPicker.isActive}
                        />
                      </div>
                    </div>
                    <PickerWheelOverlay
                      phase={cityPicker.phase}
                      wheelLabels={cityPicker.wheelLabels}
                      wheelIndex={cityPicker.wheelIndex}
                      stepDurationMs={cityPicker.stepDurationMs}
                      itemHeight={cityPicker.itemHeight}
                      windowHeight={cityPicker.windowHeight}
                      visibleRows={cityPicker.visibleRows}
                      fieldClassName={searchFieldClass}
                    >
                      <div className="relative">
                        <input
                          ref={cityInputRef}
                          type="text"
                          placeholder={tSearch("cityPlaceholder")}
                          className={searchFieldClass}
                          value={city}
                          onChange={(e) => handleCityChange(e.target.value)}
                          onFocus={() => citySuggestions.length > 0 && setShowSuggestions(true)}
                          onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                          autoComplete="off"
                        />
                      {showSuggestions && citySuggestions.length > 0 && (
                        <ul className="absolute z-50 top-full left-0 right-0 mt-1.5 rounded-xl border border-neutral-800/80 bg-neutral-900/95 backdrop-blur-xl overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,0.5)]">
                          {citySuggestions.map((s) => (
                            <li key={s}>
                              <button
                                type="button"
                                onMouseDown={() => selectSuggestion(s)}
                                className="w-full text-left px-4 py-2.5 text-sm text-slate-300 hover:bg-indigo-500/10 hover:text-white flex items-center gap-2 transition-colors"
                              >
                                <MapPin className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                {s}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      </div>
                    </PickerWheelOverlay>
                    <p className="text-[11px] text-slate-600 mt-2 leading-relaxed">
                      {tSearch("cityHint")}
                    </p>
                  </div>
                </div>

                <div className="mt-6 pt-6 border-t border-neutral-800/50">
                  <button
                    type="button"
                    onClick={() => (credits === 0 ? triggerPaywall() : handleSearch())}
                    disabled={
                      (loading || fakeLoading) ||
                      (credits !== 0 && ((!niche && !customNiche) || !city))
                    }
                    className="w-full group flex items-center justify-center gap-2.5 px-6 py-3.5 bg-white text-black hover:bg-slate-200 disabled:opacity-45 disabled:cursor-not-allowed text-sm font-bold rounded-xl transition-all shadow-[0_0_20px_rgba(255,255,255,0.06)]"
                  >
                    {loading || fakeLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-black/20 border-t-black rounded-full animate-spin" />
                        {tSearch("scanning")}
                      </>
                    ) : (
                      <>
                        <Search className="w-4 h-4 group-hover:scale-105 transition-transform" />
                        {tSearch("extractLeads")}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          )}


          {error && (
            <div className="bg-red-500/10 text-red-400 p-4 rounded-xl text-center mb-12 border border-red-500/20 font-bold">
              {error}
            </div>
          )}

          {!loading && !error && results.length === 0 && hasSearched && !historyContext && (
            <div className="text-center text-slate-500 my-16 p-8 border border-neutral-800/50 rounded-2xl border-dashed">
              <Search className="w-12 h-12 mx-auto text-neutral-700 mb-4" />
              <p className="text-lg font-medium text-slate-400">{tResults("noResultsTitle")}</p>
              <p className="text-sm mt-2 text-zinc-600">{tResults("noResultsTip")}</p>
            </div>
          )}

          <div ref={resultsRef} />

          {/* History context banner */}
          {historyContext && results.length > 0 && (
            <div className="flex items-center justify-between gap-3 mb-6 px-4 py-3 rounded-xl bg-white/[0.03] border border-white/[0.07]">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                <span className="text-sm text-zinc-300 font-medium truncate">
                  {historyContext.niche} en {historyContext.city}
                </span>
                <span className="text-xs text-zinc-600 shrink-0">
                  · {timeAgo(historyContext.createdAt)}
                </span>
              </div>
              <button
                onClick={() => {
                  setResults([]);
                  setHistoryContext(null);
                  mainRef.current?.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold shrink-0 transition-colors"
              >
                {tHistory("newSearch")}
              </button>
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
              exploreNote={
                resultInsights.explore > 0
                  ? tResults("weakResultsExplore", { count: resultInsights.explore })
                  : ""
              }
              suggestionsTitle={tResults("suggestNichesTitle")}
              sameCityLabel={tResults("suggestSameCity")}
              changeZoneLabel={tResults("changeZone")}
            />
          )}

          {primeOpportunities.length > 0 && (
            <motion.div
              className="mb-12"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className="flex items-end justify-between gap-4 mb-6">
                <h2 className="text-xl md:text-2xl font-bold text-white tracking-tight">
                  <span className="text-indigo-400 tabular-nums">
                    {primeOpportunities.filter((p) => !hiddenIndexes.includes(results.indexOf(p))).length}
                  </span>{" "}
                  {tResults("salesOpportunities")}
                </h2>
              </div>
              <div className="space-y-3">
                {primeOpportunities.map((place, index) =>
                  renderPlaceCard(place, results.indexOf(place), true, index * 0.06)
                )}
              </div>
            </motion.div>
          )}

          {exploreOpportunities.length > 0 && (
            <div className="pb-4 mb-8">
              <div className="flex items-center gap-3 mb-5">
                <div className="h-px bg-neutral-800/80 flex-1" />
                <h2 className="text-[11px] font-semibold text-amber-500/80 uppercase tracking-widest">
                  {tResults("exploreOpportunities")}
                </h2>
                <div className="h-px bg-neutral-800/80 flex-1" />
              </div>
              <div className="space-y-3">
                {exploreOpportunities.map((place, index) =>
                  renderPlaceCard(place, results.indexOf(place), false, (primeOpportunities.length + index) * 0.06)
                )}
              </div>
            </div>
          )}

          {withWebLeads.length > 0 && (
            <div className="pb-8">
              <button
                type="button"
                onClick={() => setShowWithWebLeads((v) => !v)}
                className="w-full flex items-center justify-center gap-2 py-3 text-xs font-semibold text-slate-500 hover:text-slate-300 border border-dashed border-neutral-800 hover:border-neutral-700 rounded-xl transition-colors"
              >
                {showWithWebLeads
                  ? tResults("hideWithWeb")
                  : tResults("withWebSection", { count: withWebLeads.length })}
              </button>
              {showWithWebLeads ? (
                <div className="mt-4 space-y-3 opacity-70">
                  {withWebLeads.map((place, index) =>
                    renderPlaceCard(
                      place,
                      results.indexOf(place),
                      false,
                      (primeOpportunities.length + exploreOpportunities.length + index) * 0.06
                    )
                  )}
                </div>
              ) : null}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

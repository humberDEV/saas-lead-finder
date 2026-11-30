"use client";

import { MapPin } from "lucide-react";
import type { SearchResultInsights } from "@/lib/search-result-insights";

interface Props {
  insights: SearchResultInsights;
  city: string;
  suggestions: string[];
  onTryNiche: (niche: string) => void;
  onEditSearch: () => void;
  title: string;
  body: string;
  exploreNote: string;
  suggestionsTitle: string;
  sameCityLabel: string;
  changeZoneLabel: string;
}

export function SearchResultsGuidance({ insights, city, suggestions, onTryNiche, onEditSearch, title, body,
  exploreNote, suggestionsTitle, sameCityLabel, changeZoneLabel }: Props) {
  if (insights.prime > 0 || insights.total === 0) return null;
  return <section className="rounded-[28px] bg-surface p-6 ring-1 ring-line/70 sm:p-8">
    <h2 className="font-display text-xl font-medium text-ink">{title}</h2>
    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">{body}</p>
    {insights.explore > 0 && <p className="mt-2 text-sm text-ink-muted">{exploreNote}</p>}
    {suggestions.length > 0 && city && <div className="mt-5">
      <p className="text-sm font-medium text-ink">{suggestionsTitle}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {suggestions.map((suggestion) => <button key={suggestion} type="button" onClick={() => onTryNiche(suggestion)} className="min-h-11 rounded-full bg-surface-raised px-4 text-sm text-ink transition-colors duration-150 hover:bg-line">{suggestion}</button>)}
      </div>
      <p className="mt-2 text-xs text-ink-muted">{sameCityLabel}</p>
    </div>}
    <button type="button" onClick={onEditSearch} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm text-accent-ink transition-colors duration-150 hover:text-ink"><MapPin size={16} aria-hidden />{changeZoneLabel}</button>
  </section>;
}

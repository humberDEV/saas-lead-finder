import type { Place } from "@/types";

/** Account-scoped, in-memory workspace. It is discarded with the authenticated shell. */
export type SearchWorkspace = {
  niche: string;
  customNiche: string;
  city: string;
  results: Place[];
  hiddenIndexes: number[];
  hasSearched: boolean;
  expandedMessages: number[];
  expandedCards: number[];
  historyContext: { niche: string; city: string; createdAt: string } | null;
  historyId: string | null;
  moreQuery: { niche: string; city: string } | null;
  lastSearchNiche: string;
  showWithWebLeads: boolean;
};

export type SearchHistoryItem = {
  id: string;
  niche: string;
  city: string;
  result_count: number;
  created_at: string;
};

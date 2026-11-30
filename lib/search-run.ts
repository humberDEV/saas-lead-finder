import "server-only";

import { db } from "@/lib/db";
import { trackEvent } from "@/lib/events";
import { supabase } from "@/lib/supabase";
import { cacheKey, dedupeAndSort, mapPlace, messagePrefsFor, placesCache, textSearch } from "@/lib/places";
import { countLeadOpportunities } from "@/lib/count-opportunities";
import { consumeGoogleQuota, memoryLimit, tryLock, unlock } from "@/lib/rate-limit";
import type { Account } from "@/lib/team";
import { isTrialing } from "@/lib/plans";

const CACHE_DAYS = 7; // Re-use results for 7 days before hitting Google again

export type SearchRunResult =
  | { ok: true; results: any[]; opportunityCount: number; cached: boolean; cachedAt?: string; historyId?: string | null; hasOpportunities?: boolean; hasMore?: boolean }
  | { ok: false; status: number; error: string };

/**
 * One search, shared by the app (/api/search) and the MCP tools: cache, Google spend
 * guards, credit deduction (only when there are real opportunities) and history.
 * In an Agency team the searches come from the owner's shared allowance;
 * opening messages use the person's own tone and signature.
 */
export async function runSearch({ account, actor, niche, city, locale, ip }: Pick<Account, "account" | "actor"> & {
  niche: string; city: string; locale: "es" | "en"; ip: string;
}): Promise<SearchRunResult> {
  const user = account;
  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) return { ok: false, status: 500, error: "Google API Key is not configured" };

  if (user.tokens <= 0 && user.bonusTokens <= 0) {
    return { ok: false, status: 402, error: "Sin búsquedas disponibles. Actualiza tu plan para continuar." };
  }

  // ── CACHE CHECK ─────────────────────────────────────────────────────────────
  try {
    const cached = await db.searchHistory.findRecent({
      where: { userId: user.id, niche, city, withinDays: CACHE_DAYS },
    });

    if (cached) {
      const results = cached.results as any[];
      return { ok: true, results, opportunityCount: countLeadOpportunities(results), cached: true, cachedAt: cached.created_at };
    }
  } catch {
    // Cache miss or table not created yet — continue to live fetch
  }

  // ── GOOGLE SPEND GUARDS ──────────────────────────────────────────────────────
  // Google cobra cada búsqueda en vivo aunque no descontemos crédito
  // (sin oportunidades = gratis para el usuario), así que limitamos aquí.
  if (
    !memoryLimit(`search:user:${user.id}`, 5, 60_000) ||
    !memoryLimit(`search:ip:${ip}`, 20, 10 * 60_000)
  ) {
    return { ok: false, status: 429, error: "Demasiadas búsquedas seguidas. Espera un momento." };
  }
  const lockKey = `search:${user.id}`;
  if (!tryLock(lockKey)) {
    return { ok: false, status: 429, error: "Ya hay una búsqueda en curso." };
  }

  // ── LIVE FETCH ───────────────────────────────────────────────────────────────
  try {
    // Shared cache first: the same niche + city in the last 7 days costs no Google call.
    const key = cacheKey(niche, city, locale);
    const shared = await placesCache.get(key);
    let rawPlaces: any[];
    let hasMore: boolean;
    if (shared) {
      rawPlaces = shared.page1;
      hasMore = Boolean(shared.page2?.length || shared.next_page_token);
    } else {
      if (!(await consumeGoogleQuota(user.id, user.plan, "search", isTrialing(user)))) {
        return { ok: false, status: 429, error: "Has alcanzado el máximo de búsquedas nuevas por hoy. Vuelve mañana." };
      }
      // One page (20 results) per search; page two only on "see more".
      const page = await textSearch(apiKey, { textQuery: `${niche} en ${city}`, languageCode: locale });
      rawPlaces = page.places;
      hasMore = Boolean(page.nextPageToken);
      await placesCache.setPage1(key, page.places, page.nextPageToken);
    }

    const uniquePlaces = dedupeAndSort(rawPlaces.map((place) => mapPlace(place, locale, { prefs: messagePrefsFor(actor), niche })));

    // Descontar crédito solo si hay leads reales (sin web + contactables)
    const hasOpportunities = uniquePlaces.some((p: any) => p.score >= 40);
    const now = new Date().toISOString();

    if (hasOpportunities) {
      // Consume bonus_tokens first, then plan tokens
      const deductField =
        user.bonusTokens > 0
          ? { bonus_tokens: { decrement: 1 } as const }
          : { tokens: { decrement: 1 } as const };

      await db.user.update({
        where: { clerkId: user.clerkId },
        data: {
          ...deductField,
          searches_count_increment: true,
          last_search_at: now,
          ...(!user.firstSearchAt ? { first_search_at: now } : {}),
        },
      });

      // Atomic guard: set first_limit_reached_at only if it's still null.
      // This prevents duplicate limit emails when two searches race with tokens=1.
      if (user.plan === "free" && user.tokens <= 1 && !user.firstLimitReachedAt) {
        const { data: claimed } = await supabase
          .from("users")
          .update({ first_limit_reached_at: now })
          .eq("clerk_id", user.clerkId)
          .is("first_limit_reached_at", null)
          .select("id");

        if (claimed && claimed.length > 0) {
          await trackEvent(user.id, "free_limit_reached");
        }
      }

      await trackEvent(user.id, "search_completed", { niche, city, resultCount: uniquePlaces.length });
    }

    // Guardar en historial y devolver el ID para que el cliente pueda mutar los results
    let historyId: string | null = null;
    try {
      historyId = await db.searchHistory.create({
        data: {
          userId: user.id,
          niche,
          city,
          results: uniquePlaces,
          resultCount: uniquePlaces.length,
        },
      });
    } catch (err) {
      console.error("[search_history] Error al guardar:", err);
    }

    const opportunityCount = countLeadOpportunities(uniquePlaces);

    return { ok: true, results: uniquePlaces as any[], opportunityCount, cached: false, historyId, hasOpportunities, hasMore };
  } catch (error: any) {
    console.error("[search]", error?.message);
    return { ok: false, status: 500, error: "Error al buscar negocios." };
  } finally {
    unlock(lockKey);
  }
}

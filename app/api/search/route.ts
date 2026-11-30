import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { getAccount } from "@/lib/team";
import { trackEvent } from "@/lib/events";
import { supabase } from "@/lib/supabase";
import { cacheKey, dedupeAndSort, mapPlace, messagePrefsFor, placesCache, textSearch } from "@/lib/places";
import { countLeadOpportunities } from "@/lib/count-opportunities";
import {
  cleanQueryText,
  consumeGoogleQuota,
  getClientIp,
  memoryLimit,
  tooManyRequests,
  tryLock,
  unlock,
} from "@/lib/rate-limit";

const CACHE_DAYS = 7; // Re-use results for 7 days before hitting Google again

export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const niche = cleanQueryText(searchParams.get("niche"));
  const city = cleanQueryText(searchParams.get("city"));
  const locale = searchParams.get("locale") === "en" ? "en" : "es";

  if (!niche || !city) {
    return NextResponse.json(
      { error: "Niche and city are required (2-80 characters)" },
      { status: 400 }
    );
  }

  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "Google API Key is not configured" },
      { status: 500 }
    );
  }

  // Get user and apply monthly reset if needed
  // In an Agency team the searches come from the owner's shared allowance;
  // opening messages use the person's own tone and signature.
  let user;
  let actor;
  try {
    ({ account: user, actor } = await getAccount(userId));
  } catch {
    return NextResponse.json({ error: "Error al obtener el usuario." }, { status: 500 });
  }

  if (user.tokens <= 0 && user.bonusTokens <= 0) {
    return NextResponse.json(
      { error: "Sin búsquedas disponibles. Actualiza tu plan para continuar." },
      { status: 402 }
    );
  }

  // ── CACHE CHECK ─────────────────────────────────────────────────────────────
  try {
    const cached = await db.searchHistory.findRecent({
      where: { userId: user.id, niche, city, withinDays: CACHE_DAYS },
    });

    if (cached) {
      const results = cached.results as any[];
      return NextResponse.json({
        results,
        opportunityCount: countLeadOpportunities(results),
        cached: true,
        cachedAt: cached.created_at,
      });
    }
  } catch {
    // Cache miss or table not created yet — continue to live fetch
  }

  // ── GOOGLE SPEND GUARDS ──────────────────────────────────────────────────────
  // Google cobra cada búsqueda en vivo aunque no descontemos crédito
  // (sin oportunidades = gratis para el usuario), así que limitamos aquí.
  const ip = getClientIp(request);
  if (
    !memoryLimit(`search:user:${user.id}`, 5, 60_000) ||
    !memoryLimit(`search:ip:${ip}`, 20, 10 * 60_000)
  ) {
    return tooManyRequests();
  }
  const lockKey = `search:${user.id}`;
  if (!tryLock(lockKey)) {
    return tooManyRequests("Ya hay una búsqueda en curso.");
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
      if (!(await consumeGoogleQuota(user.id, user.plan, "search"))) {
        return tooManyRequests(
          "Has alcanzado el máximo de búsquedas nuevas por hoy. Vuelve mañana."
        );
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
          .eq("clerk_id", userId)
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

    return NextResponse.json({
      results: uniquePlaces as any[],
      opportunityCount,
      historyId,
      hasOpportunities,
      hasMore,
    });
  } catch (error: any) {
    console.error("[api/search]", error?.message);
    return NextResponse.json({ error: "Error al buscar negocios." }, { status: 500 });
  } finally {
    unlock(lockKey);
  }
}

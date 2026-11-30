import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { getAccount } from "@/lib/team";
import { cleanQueryText, memoryLimit, tooManyRequests, tryLock, unlock } from "@/lib/rate-limit";
import { cacheKey, dedupeAndSort, mapPlace, messagePrefsFor, placesCache, textSearch } from "@/lib/places";

/**
 * GET ?niche&city&locale&historyId — the next 20 results of a search.
 * Does not use a search credit: it is the same search, one page further.
 * Served from the shared cache when someone already asked for it this week.
 */
export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const niche = cleanQueryText(searchParams.get("niche"));
  const city = cleanQueryText(searchParams.get("city"));
  const locale = searchParams.get("locale") === "en" ? "en" : "es";
  const historyId = searchParams.get("historyId");
  if (!niche || !city) return NextResponse.json({ error: "niche and city required" }, { status: 400 });

  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Google API Key is not configured" }, { status: 500 });

  const { account: user, actor } = await getAccount(userId);
  if (user.plan === "free") return NextResponse.json({ error: "upgrade_required" }, { status: 402 });
  if (!memoryLimit(`search-more:user:${user.id}`, 10, 10 * 60_000)) return tooManyRequests();

  const lockKey = `search-more:${user.id}`;
  if (!tryLock(lockKey)) return tooManyRequests("Ya estamos cargando más resultados.");

  try {
    const key = cacheKey(niche, city, locale);
    const cached = await placesCache.get(key);
    let page2: any[] | null = cached?.page2 ?? null;

    if (!page2) {
      const textQuery = `${niche} en ${city}`;
      let token = cached?.next_page_token ?? null;
      try {
        if (!token) throw new Error("no token");
        page2 = (await textSearch(apiKey, { textQuery, languageCode: locale, pageToken: token })).places;
      } catch {
        // Expired or missing token: ask page one again for a fresh one.
        const first = await textSearch(apiKey, { textQuery, languageCode: locale });
        token = first.nextPageToken;
        if (!token) return NextResponse.json({ results: [], hasMore: false });
        page2 = (await textSearch(apiKey, { textQuery, languageCode: locale, pageToken: token })).places;
      }
      await placesCache.setPage2(key, page2);
    }

    let existing: { name: string; address: string }[] = [];
    if (historyId) {
      const history = await db.searchHistory.findById({ id: historyId, userId: user.id }).catch(() => null);
      existing = (history?.results as any[]) ?? [];
    }
    const fresh = dedupeAndSort(page2.map((place) => mapPlace(place, locale, { prefs: messagePrefsFor(actor), niche })), existing);

    if (historyId && fresh.length) {
      await db.searchHistory.appendResults({ id: historyId, userId: user.id, results: fresh }).catch((err) => {
        console.error("[search/more] history not updated:", err?.message);
      });
    }

    return NextResponse.json({ results: fresh, hasMore: false });
  } catch (error: any) {
    console.error("[api/search/more]", error?.message);
    return NextResponse.json({ error: "Error al cargar más resultados." }, { status: 500 });
  } finally {
    unlock(lockKey);
  }
}

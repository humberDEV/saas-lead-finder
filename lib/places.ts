import { parsePhoneNumber } from "libphonenumber-js/max";
import { supabase } from "./supabase";
import { calculateOpportunityScore } from "./score";
import { buildMessages, DEFAULT_PREFS, type MessagePrefs } from "./messages/library";

/**
 * Google Places (New) text search, one page (20 results) at a time.
 * Only the fields the score and the CRM need: no photos or opening hours.
 */
const GOOGLE_URL = "https://places.googleapis.com/v1/places:searchText";
const FIELD_MASK =
  "places.id,places.displayName,places.formattedAddress,places.websiteUri,places.googleMapsUri,places.rating,places.userRatingCount,places.businessStatus,places.internationalPhoneNumber,places.nationalPhoneNumber,nextPageToken";

export const SHARED_CACHE_DAYS = 7;

export type MappedPlace = ReturnType<typeof mapPlace>;

export async function textSearch(
  apiKey: string,
  body: { textQuery: string; languageCode: string } | { textQuery: string; languageCode: string; pageToken: string }
): Promise<{ places: any[]; nextPageToken: string | null }> {
  const res = await fetch(GOOGLE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": apiKey, "X-Goog-FieldMask": FIELD_MASK },
    body: JSON.stringify({ pageSize: 20, ...body }),
  });
  const data = await res.json();
  if (!res.ok || data.error) {
    console.error("Google Places API Error:", data?.error ?? res.statusText);
    throw new Error(`Google API Error: ${data?.error?.message || res.statusText}`);
  }
  return { places: data.places ?? [], nextPageToken: data.nextPageToken ?? null };
}

function hasWhatsappNumber(phone: string | null): boolean {
  if (!phone) return false;
  try {
    const type = parsePhoneNumber(phone)?.getType();
    // Definitely a landline → no WhatsApp; anything else may be a mobile.
    return type !== "FIXED_LINE" && type !== "UAN" && type !== "SHARED_COST";
  } catch {
    return phone.startsWith("+");
  }
}

export function mapPlace(place: any, locale: "es" | "en", opts: { prefs?: MessagePrefs; niche?: string | null } = {}) {
  const hasWebsite = !!place.websiteUri;
  const rating = place.rating || 0;
  const userRatingsTotal = place.userRatingCount || 0;
  const businessStatus = place.businessStatus || "";
  const phone = place.internationalPhoneNumber || place.nationalPhoneNumber || null;
  const { score, explanation, temperature, label } = calculateOpportunityScore(hasWebsite, rating, userRatingsTotal, businessStatus, phone);
  const name = place.displayName?.text || "Sin nombre";
  const address = place.formattedAddress || "";
  const suggestedMessage = buildMessages(
    { name, address, phone, rating, reviewCount: userRatingsTotal, hasWebsite, niche: opts.niche },
    opts.prefs ?? DEFAULT_PREFS,
    locale
  ).whatsappFirst;
  return {
    name,
    address,
    phone,
    has_whatsapp: hasWhatsappNumber(phone),
    website: place.websiteUri || null,
    has_website: hasWebsite,
    rating,
    user_ratings_total: userRatingsTotal,
    business_status: businessStatus,
    place_id: place.id?.replace(/^places\//, "") ?? null,
    google_maps_uri: place.googleMapsUri ?? null,
    score,
    temperature,
    scoreLabel: label,
    scoreExplanation: explanation,
    suggestedMessage,
  };
}

/** Unique by name + address, best opportunities first. */
export function dedupeAndSort(places: MappedPlace[], existing: { name: string; address: string }[] = []): MappedPlace[] {
  const seen = new Set(existing.map((p) => p.name + p.address));
  const out: MappedPlace[] = [];
  for (const place of places) {
    const key = place.name + place.address;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(place);
  }
  return out.sort((a, b) => b.score - a.score);
}

export function cacheKey(niche: string, city: string, locale: string) {
  const norm = (v: string) => v.trim().toLocaleLowerCase("es").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
  return `${locale}|${norm(niche)}|${norm(city)}`;
}

type CacheRow = { query_key: string; page1: any[]; page2: any[] | null; next_page_token: string | null; created_at: string };

/**
 * Raw Google pages shared between users for 7 days, so the same niche + city
 * costs one Google call per week. Best-effort: without the table it just misses.
 */
export const placesCache = {
  async get(key: string): Promise<CacheRow | null> {
    const since = new Date(Date.now() - SHARED_CACHE_DAYS * 86_400_000).toISOString();
    const { data, error } = await supabase.from("places_cache").select("*").eq("query_key", key).gte("created_at", since).maybeSingle();
    if (error) return null;
    return (data as CacheRow) ?? null;
  },
  async setPage1(key: string, page1: any[], nextPageToken: string | null) {
    const { error } = await supabase.from("places_cache").upsert({
      query_key: key, page1, page2: null, next_page_token: nextPageToken, created_at: new Date().toISOString(),
    });
    if (error) console.error("[places_cache] not saved:", error.message);
  },
  async setPage2(key: string, page2: any[]) {
    const { error } = await supabase.from("places_cache").update({ page2, next_page_token: null }).eq("query_key", key);
    if (error) console.error("[places_cache] page 2 not saved:", error.message);
  },
};

/** The user's message prefs, signing with their saved name or their first name. */
export function messagePrefsFor(user: { messagePrefs: MessagePrefs; name: string | null }): MessagePrefs {
  return { ...user.messagePrefs, sender: user.messagePrefs.sender || user.name?.split(" ")[0] || null };
}

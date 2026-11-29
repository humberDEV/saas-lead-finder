import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import CITIES, { CITIES_EN } from "@/lib/cities";
import { cleanQueryText, getClientIp, memoryLimit } from "@/lib/rate-limit";

const LOCAL_CITIES = Array.from(new Set([...CITIES, ...CITIES_EN]));
const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const LOCAL_INDEX = LOCAL_CITIES.map((c) => ({ city: c, key: fold(c) }));

// Caché en memoria de respuestas de Google (por instancia, 24 h).
const CACHE_TTL = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; suggestions: string[] }>();

function localMatches(input: string): string[] {
  const q = fold(input);
  const starts = LOCAL_INDEX.filter((c) => c.key.startsWith(q));
  const contains = LOCAL_INDEX.filter((c) => !c.key.startsWith(q) && c.key.includes(q));
  return [...starts, ...contains].slice(0, 6).map((c) => c.city);
}

export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  const { searchParams } = new URL(request.url);
  const input = cleanQueryText(searchParams.get("input"), 60);
  if (!input) return NextResponse.json({ suggestions: [] });

  // 1. Lista local: gratis, cubre la mayoría de búsquedas.
  const local = localMatches(input);
  if (local.length >= 3) return NextResponse.json({ suggestions: local });

  // 2. Caché de Google.
  const key = fold(input);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    return NextResponse.json({ suggestions: hit.suggestions });
  }

  // 3. Límite antes de gastar en Google (degradamos a la lista local).
  const ip = getClientIp(request);
  if (
    !memoryLimit(`ac:user:${userId}`, 40, 60_000) ||
    !memoryLimit(`ac:ip:${ip}`, 120, 60_000)
  ) {
    return NextResponse.json({ suggestions: local });
  }

  const apiKey = process.env.GOOGLE_API_KEY;
  if (!apiKey) return NextResponse.json({ suggestions: local });

  try {
    const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
      },
      body: JSON.stringify({
        input,
        includedPrimaryTypes: ["locality", "administrative_area_level_3", "administrative_area_level_2"],
        languageCode: "es",
      }),
    });

    const data = await res.json();
    if (!res.ok || data.error) {
      console.error("[autocomplete] Google API error:", JSON.stringify(data.error ?? data));
      return NextResponse.json({ suggestions: local });
    }

    const remote: string[] = (data.suggestions ?? [])
      .map((s: any) => s.placePrediction?.text?.text as string)
      .filter(Boolean);
    const suggestions = Array.from(new Set([...local, ...remote])).slice(0, 6);

    if (cache.size > 2000) cache.clear();
    cache.set(key, { at: Date.now(), suggestions });

    return NextResponse.json({ suggestions });
  } catch (err) {
    console.error("[autocomplete] fetch failed:", err);
    return NextResponse.json({ suggestions: local });
  }
}

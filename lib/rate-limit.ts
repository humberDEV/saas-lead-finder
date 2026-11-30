import "server-only";
import { supabase } from "./supabase";

/**
 * Protección de gasto en Google Places.
 *
 * Dos capas:
 * 1. `memoryLimit` — ventana deslizante en memoria (por instancia del servidor).
 *    Frena ráfagas y bucles rápidos por usuario e IP. No es global en Vercel,
 *    por eso existe la capa 2.
 * 2. `consumeGoogleQuota` — tope diario por usuario contado en Supabase
 *    (search_history). Es global y sobrevive a reinicios.
 */

type Bucket = number[];
const buckets = new Map<string, Bucket>();
const MAX_KEYS = 10_000;

/** true si la petición entra en el límite; false si hay que responder 429. */
export function memoryLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > MAX_KEYS) {
    // Evita crecer sin límite: borra las claves más antiguas.
    const oldest = buckets.keys().next().value;
    if (oldest) buckets.delete(oldest);
  }
  return true;
}

/** Candado por clave para impedir peticiones en paralelo del mismo usuario. */
const inFlight = new Set<string>();
export function tryLock(key: string): boolean {
  if (inFlight.has(key)) return false;
  inFlight.add(key);
  return true;
}
export function unlock(key: string) {
  inFlight.delete(key);
}

export function getClientIp(request: Request): string {
  const fwd = request.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

export type GoogleCallKind = "search";

/** Llamadas reales a Google permitidas por usuario y día. */
export const DAILY_GOOGLE_LIMITS: Record<GoogleCallKind, { free: number; trial: number; paid: number }> = {
  // During the 7-day trial, searches with no opportunities don't use the 15 trial searches
  // but still cost a Google call, so the trial gets a lower daily cap.
  search: { free: 6, trial: 15, paid: 60 },
};

// Cada búsqueda en vivo deja una fila en search_history, así que contamos ahí.
const QUOTA_TABLE: Record<GoogleCallKind, string> = {
  search: "search_history",
};

/**
 * Comprueba el tope diario de llamadas a Google del usuario (id interno).
 * Si la consulta falla, deja pasar: la capa en memoria sigue activa.
 */
export async function consumeGoogleQuota(
  userId: string,
  plan: string | null | undefined,
  kind: GoogleCallKind,
  trialing = false
): Promise<boolean> {
  const limits = DAILY_GOOGLE_LIMITS[kind];
  const limit = !plan || plan === "free" ? limits.free : trialing ? limits.trial : limits.paid;
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { count, error } = await supabase
    .from(QUOTA_TABLE[kind])
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);

  if (error) {
    console.error("[rate-limit] quota count failed:", error.message);
    return true;
  }
  if ((count ?? 0) >= limit) {
    console.warn(`[rate-limit] daily ${kind} quota reached for user ${userId} (${count}/${limit})`);
    return false;
  }
  return true;
}

export function tooManyRequests(message = "Demasiadas peticiones. Espera un momento.") {
  return Response.json({ error: message }, { status: 429 });
}

/** Limpia y valida texto libre que acaba en una consulta a Google. */
export function cleanQueryText(value: string | null, max = 80): string | null {
  if (!value) return null;
  // eslint-disable-next-line no-control-regex
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (cleaned.length < 2 || cleaned.length > max) return null;
  return cleaned;
}

import "server-only";
import { cookies, headers } from "next/headers";

type CookieJar = { get(name: string): { value: string } | undefined };
const ID = /^[\w-]{8,64}$/;
const GOALS = new Set(["user_signed_up", "search_completed", "free_limit_reached", "paywall_viewed", "checkout_started"]);

function config() {
  if (process.env.NEXT_PUBLIC_MINILYTICS_ENABLED !== "true") return null;
  const base = process.env.NEXT_PUBLIC_MINILYTICS_URL;
  const site = process.env.NEXT_PUBLIC_MINILYTICS_SITE_ID;
  const domain = process.env.NEXT_PUBLIC_MINILYTICS_HOSTNAME;
  if (!base || !site || !domain) return null;
  try {
    const url = new URL(base);
    return url.protocol === "https:" ? { origin: url.origin, site, domain } : null;
  } catch { return null; }
}

/** Preserve Clerk's reference and all existing Stripe metadata. */
export function minilyticsMetadata(jar: CookieJar): Record<string, string> {
  const cfg = config();
  if (!cfg) return {};
  const meta: Record<string, string> = { ml_site_id: cfg.site };
  if (jar.get("huntly_analytics_consent")?.value !== "granted") return meta;
  const vid = jar.get("ml_vid")?.value;
  const sid = jar.get("ml_sid")?.value;
  if (vid && ID.test(vid)) meta.ml_visitor_id = vid;
  if (sid && ID.test(sid)) meta.ml_session_id = sid;
  return meta;
}

/** Mirror existing, successful product events to the native collector, without a new API credential. */
export async function trackMinilyticsGoal(name: string, properties?: Record<string, unknown>) {
  const cfg = config();
  if (!cfg || !GOALS.has(name)) return;
  try {
    const jar = await cookies();
    const meta = minilyticsMetadata(jar);
    if (!meta.ml_visitor_id || !meta.ml_session_id) return;
    const incoming = await headers();
    const referer = incoming.get("referer");
    const ua = incoming.get("user-agent");
    if (!referer || !ua) return;
    const url = new URL(referer);
    if (url.hostname !== cfg.domain && !url.hostname.endsWith(`.${cfg.domain}`)) return;
    // URLs and event properties must not forward account credentials or billing identifiers.
    for (const key of Array.from(url.searchParams.keys())) {
      if (!["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref"].includes(key)) url.searchParams.delete(key);
    }
    url.hash = "";
    const props = Object.fromEntries(Object.entries(properties ?? {}).filter(([k, v]) =>
      ["planKey", "resultCount", "count"].includes(k) && (typeof v === "string" || typeof v === "number")
    ));
    const outgoing: Record<string, string> = { "Content-Type": "text/plain", "User-Agent": ua };
    for (const key of ["x-vercel-ip-country", "x-vercel-ip-country-region", "x-vercel-ip-city", "x-vercel-ip-latitude", "x-vercel-ip-longitude"]) {
      const value = incoming.get(key);
      if (value) outgoing[key] = value;
    }
    // Keep user_signed_up for existing funnels; signup_completed is its explicit completion goal.
    for (const goal of name === "user_signed_up" ? [name, "signup_completed"] : [name]) {
      const response = await fetch(`${cfg.origin}/api/event`, {
        method: "POST", headers: outgoing, cache: "no-store",
        body: JSON.stringify({ w: cfg.site, t: "goal", u: url.toString(), vid: meta.ml_visitor_id, sid: meta.ml_session_id, n: goal, p: props }),
        signal: AbortSignal.timeout(1500),
      });
      if (!response.ok) console.warn("[minilytics] Goal not recorded:", goal, response.status);
    }
  } catch { /* Optional analytics cannot interrupt registration, search or billing. */ }
}

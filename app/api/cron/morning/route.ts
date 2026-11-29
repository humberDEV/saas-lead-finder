import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { db, OPEN_LEAD_STATUSES } from "@/lib/db";
import { limitsForUser } from "@/lib/plans";
import { getStreak, localDay, DEFAULT_TZ, isTimezone } from "@/lib/streak";
import { sendMorningDigestEmail } from "@/lib/email";
import { unsubscribeUrl } from "@/lib/email-links";
import { trackEvent } from "@/lib/events";
import type { DigestItem } from "@/emails/MorningDigestEmail";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * GET /api/cron/morning?band=eu|am — the morning list by email.
 * Two daily runs (vercel.json): 07:00 UTC for Europe/Africa, 13:00 UTC for the Americas,
 * so it lands around 8:00 local time. Pro and Agency get it every day; Go gets a
 * summary on Mondays. Skipped when there is nothing to call.
 */
function band(tz: string | null): "eu" | "am" {
  const zone = isTimezone(tz) ? tz! : DEFAULT_TZ;
  const now = new Date();
  const local = new Date(now.toLocaleString("en-US", { timeZone: zone }));
  const offsetHours = (local.getTime() - new Date(now.toLocaleString("en-US", { timeZone: "UTC" })).getTime()) / 3_600_000;
  return offsetHours > -3 ? "eu" : "am";
}

function cityOf(address: string) {
  const parts = address.split(",").map((p) => p.trim()).filter(Boolean);
  return (parts.length >= 2 ? parts[parts.length - 2] : parts[0] ?? "").replace(/^\d{4,6}\s*/, "");
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization");
  const isVercel = authHeader === `Bearer ${process.env.CRON_SECRET}`;
  const isManual = request.headers.get("x-cron-secret") === process.env.CRON_SECRET;
  if (!process.env.CRON_SECRET || (!isVercel && !isManual)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const target = new URL(request.url).searchParams.get("band") === "am" ? "am" : "eu";
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://huntly.app";
  let sent = 0;
  let skipped = 0;

  const { data: users, error } = await supabase
    .from("users")
    .select("*")
    .neq("plan", "free")
    .not("email", "is", null)
    .limit(5000);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  for (const row of users ?? []) {
    if (row.email_digest === false) { skipped++; continue; }
    if (band(row.timezone) !== target) continue;

    const limits = limitsForUser({ plan: row.plan, pricingVersion: row.pricing_version, trialEndsAt: row.trial_ends_at });
    const today = localDay(new Date(), row.timezone);
    const isMonday = new Date(`${today}T12:00:00Z`).getUTCDay() === 1;
    const kind = limits.proCrm ? "daily" : isMonday ? "weekly" : null;
    if (!kind) continue;

    const leads = (await db.savedLead.findMany({ where: { userId: row.id } }).catch(() => [])).filter(Boolean) as NonNullable<Awaited<ReturnType<typeof db.savedLead.findMany>>[number]>[];
    const open = leads.filter((lead) => OPEN_LEAD_STATUSES.includes(lead.status) && lead.phone);
    const due = open
      .filter((lead) => lead.nextFollowUpAt && localDay(new Date(lead.nextFollowUpAt), row.timezone) <= today)
      .sort((a, b) => new Date(a.nextFollowUpAt!).getTime() - new Date(b.nextFollowUpAt!).getTime());
    const fresh = open.filter((lead) => lead.status === "PENDIENTE" && !due.includes(lead)).sort((a, b) => b.score - a.score);
    if (due.length === 0 && fresh.length === 0) { skipped++; continue; }

    const dueItems: DigestItem[] = due.slice(0, 6).map((lead) => {
      const overdue = localDay(new Date(lead.nextFollowUpAt!), row.timezone) < today;
      return { name: lead.name, detail: overdue ? "pendiente desde antes" : "toca hoy", overdue };
    });
    const freshItems: DigestItem[] = fresh.slice(0, kind === "daily" ? 3 : 5).map((lead) => ({
      name: lead.name,
      detail: [cityOf(lead.address), lead.reviewCount ? `${lead.reviewCount} reseñas` : null].filter(Boolean).join(" · "),
    }));

    const weekAgo = Date.now() - 7 * 86_400_000;
    const streak = await getStreak(row.id, row.timezone).catch(() => ({ current: 0 }));
    const ok = await sendMorningDigestEmail(row.email, {
      kind,
      name: row.name,
      due: dueItems,
      dueCount: due.length,
      fresh: freshItems,
      freshCount: fresh.length,
      streak: streak.current,
      weekNew: leads.filter((lead) => new Date(lead.createdAt).getTime() > weekAgo).length,
      weekWon: leads.filter((lead) => lead.status === "CERRADO" && new Date(lead.updatedAt ?? lead.createdAt).getTime() > weekAgo).length,
      openUrl: `${baseUrl}/dashboard?call=1`,
      pricingUrl: `${baseUrl}/pricing?plan=pro&from=morning_email`,
      unsubscribeUrl: unsubscribeUrl(baseUrl, row.id),
    }, `morning/${row.id}/${today}`);
    if (ok) {
      sent++;
      await trackEvent(row.id, kind === "daily" ? "morning_email_sent" : "weekly_email_sent", { due: due.length, fresh: fresh.length }).catch(() => {});
    }
  }

  return NextResponse.json({ band: target, sent, skipped });
}

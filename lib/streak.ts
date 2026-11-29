import { supabase } from "./supabase";

/**
 * Streak: consecutive working days with at least one contact (call, WhatsApp,
 * email, a stage change). Saturdays and Sundays never break it, and count when
 * you do work them. Days are the user's local days.
 */

export const DEFAULT_TZ = "Europe/Madrid";

export function isTimezone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** YYYY-MM-DD in a timezone. */
export function localDay(date: Date, tz: string | null | undefined): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: isTimezone(tz) ? tz : DEFAULT_TZ }).format(date);
}

/** Local hour (0–23) in a timezone. */
export function localHour(date: Date, tz: string | null | undefined): number {
  return Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: isTimezone(tz) ? tz : DEFAULT_TZ }).format(date));
}

function addDays(day: string, delta: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function isWeekend(day: string): boolean {
  const w = new Date(`${day}T12:00:00Z`).getUTCDay();
  return w === 0 || w === 6;
}

/** Counts one contact action for today. Best-effort: never blocks the action. */
export async function recordActivity(userId: string, tz: string | null | undefined) {
  const day = localDay(new Date(), tz);
  try {
    const { data } = await supabase.from("daily_activity").select("actions").eq("user_id", userId).eq("day", day).maybeSingle();
    const actions = (data?.actions ?? 0) + 1;
    const { error } = await supabase.from("daily_activity").upsert({ user_id: userId, day, actions }, { onConflict: "user_id,day" });
    if (error) console.error("[streak] not recorded:", error.message);
  } catch (err) {
    console.error("[streak] not recorded:", err);
  }
}

export type Streak = { current: number; best: number; activeToday: boolean; today: string; days: string[] };

/** Current and best streak from the last ~400 days of activity. */
export async function getStreak(userId: string, tz: string | null | undefined): Promise<Streak> {
  const today = localDay(new Date(), tz);
  const since = addDays(today, -400);
  const { data, error } = await supabase
    .from("daily_activity")
    .select("day")
    .eq("user_id", userId)
    .gte("day", since)
    .order("day", { ascending: false });
  const days = error ? [] : (data ?? []).map((row: { day: string }) => row.day);
  const active = new Set(days);
  const activeToday = active.has(today);

  // Current: walk back from today (or yesterday if today has nothing yet).
  let current = 0;
  let cursor = activeToday ? today : addDays(today, -1);
  for (let i = 0; i < 400; i++) {
    if (active.has(cursor)) current += 1;
    else if (!isWeekend(cursor)) break;
    cursor = addDays(cursor, -1);
  }

  // Best: longest run in the window, same weekend rule.
  let best = current;
  let run = 0;
  for (let day = since; day <= today; day = addDays(day, 1)) {
    if (active.has(day)) run += 1;
    else if (!isWeekend(day)) run = 0;
    best = Math.max(best, run);
  }

  return { current, best, activeToday, today, days: days.slice(0, 35) };
}

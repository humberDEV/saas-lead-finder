import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { getAccount } from "@/lib/team";
import { limitsForUser } from "@/lib/plans";

/**
 * GET: this week's touches (last 7 days), for the weekly pipeline summary.
 * Pro only: Go has no activity log, so the client builds its summary from leads alone.
 */
export async function GET() {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const user = await getAccount(userId).then((a) => a.account);
  if (!limitsForUser(user).proCrm) return NextResponse.json({ locked: true });

  const now = Date.now();
  const since = new Date(now - 7 * 86_400_000).toISOString();
  const previousSince = new Date(now - 14 * 86_400_000).toISOString();
  try {
    // Last 14 days: this week and the week before, to show the trend.
    const rows = await db.leadActivity.findSince({ userId: user.id, since: previousSince });
    const count = (from: string, to: string | null) => {
      const start = Date.parse(from);
      const end = to === null ? Infinity : Date.parse(to);
      const inRange = rows.filter((row) => { const at = Date.parse(row.created_at); return at >= start && at < end; });
      return {
        touches: inRange.filter((row) => row.type !== "status").length,
        won: inRange.filter((row) => row.type === "status" && row.body?.endsWith("→CERRADO")).length,
      };
    };
    const current = count(since, null);
    const previous = count(previousSince, since);
    return NextResponse.json({ locked: false, since, ...current, previousTouches: previous.touches, previousWon: previous.won });
  } catch {
    return NextResponse.json({ locked: false, since, touches: 0, won: 0, previousTouches: null, previousWon: null });
  }
}

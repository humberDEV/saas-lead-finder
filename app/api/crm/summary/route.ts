import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { getOrCreateUser } from "@/lib/tokens";
import { limitsForUser } from "@/lib/plans";

/**
 * GET: this week's touches (last 7 days), for the weekly pipeline summary.
 * Pro only: Go has no activity log, so the client builds its summary from leads alone.
 */
export async function GET() {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const user = await getOrCreateUser(userId);
  if (!limitsForUser(user).proCrm) return NextResponse.json({ locked: true });

  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  try {
    const rows = await db.leadActivity.findSince({ userId: user.id, since });
    const touches = rows.filter((row) => row.type !== "status").length;
    const won = rows.filter((row) => row.type === "status" && row.body?.endsWith("→CERRADO")).length;
    return NextResponse.json({ locked: false, since, touches, won });
  } catch {
    return NextResponse.json({ locked: false, since, touches: 0, won: 0 });
  }
}

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { getAccount } from "@/lib/team";

export async function GET() {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  try {
    const user = await getAccount(userId).then((a) => a.account);
    if (user.plan === "free") return NextResponse.json([]);
    const history = await db.searchHistory.findByUser({ userId: user.id, limit: 100 });
    return NextResponse.json(history);
  } catch {
    return NextResponse.json({ error: "history_failed" }, { status: 503 });
  }
}

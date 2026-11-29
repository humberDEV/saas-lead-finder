import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getOrCreateUser } from "@/lib/tokens";
import { getStreak, recordActivity } from "@/lib/streak";
import { memoryLimit } from "@/lib/rate-limit";

/** GET: current streak. POST: a contact happened (call or WhatsApp opened from the app). */
export async function GET() {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const user = await getOrCreateUser(userId);
  return NextResponse.json(await getStreak(user.id, user.timezone));
}

export async function POST() {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const user = await getOrCreateUser(userId);
  if (memoryLimit(`streak:${user.id}`, 120, 60 * 60_000)) await recordActivity(user.id, user.timezone);
  return NextResponse.json(await getStreak(user.id, user.timezone));
}

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { trackEvent, CLIENT_EVENTS } from "@/lib/events";

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  const { event, properties } = await request.json().catch(() => ({}));
  if (!CLIENT_EVENTS.includes(event)) {
    return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  }

  const user = await db.user.findUnique({ where: { clerkId: userId } });
  if (user) {
    const safe = properties && typeof properties === "object" && !Array.isArray(properties) ? properties : {};
    await trackEvent(user.id, event, { ...safe, plan: user.plan });
  }

  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";

const TONES = ["cercano", "profesional", "directo"];

/**
 * PATCH — the user's own preferences:
 * { emailDigest?: boolean, tone?: "cercano"|"profesional"|"directo",
 *   offerKind?: "web"|"custom", offerText?: string, senderName?: string }
 */
export async function PATCH(request: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const body = await request.json().catch(() => ({}));
  const patch: Parameters<typeof db.user.setPrefs>[1] = {};
  if (typeof body.emailDigest === "boolean") patch.email_digest = body.emailDigest;
  if (TONES.includes(body.tone)) patch.msg_tone = body.tone;
  if (body.offerKind === "web" || body.offerKind === "custom") patch.offer_kind = body.offerKind;
  if (typeof body.offerText === "string") patch.offer_text = body.offerText.trim().slice(0, 140) || null;
  if (typeof body.senderName === "string") patch.sender_name = body.senderName.trim().slice(0, 60) || null;
  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "invalid" }, { status: 400 });
  await db.user.setPrefs(userId, patch);
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";

/** PATCH { emailDigest?: boolean } — the user's own preferences. */
export async function PATCH(request: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const body = await request.json().catch(() => ({}));
  if (typeof body.emailDigest !== "boolean") return NextResponse.json({ error: "invalid" }, { status: 400 });
  await db.user.setPrefs(userId, { email_digest: body.emailDigest });
  return NextResponse.json({ ok: true, emailDigest: body.emailDigest });
}

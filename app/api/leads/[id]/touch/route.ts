import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { getAccount } from "@/lib/team";
import { limitsForUser } from "@/lib/plans";
import { recordActivity } from "@/lib/streak";
import { memoryLimit } from "@/lib/rate-limit";

/**
 * POST { kind: "call" | "whatsapp" } — a call or WhatsApp opened from the app.
 * Every plan: streak + the lead's "last attempt". Pro also keeps it in the history.
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const { kind } = await request.json().catch(() => ({}));
  if (kind !== "call" && kind !== "whatsapp") return NextResponse.json({ error: "invalid_kind" }, { status: 400 });

  const { account: user, actor } = await getAccount(userId);
  if (user.plan === "free") return NextResponse.json({ error: "upgrade_required" }, { status: 402 });
  if (!memoryLimit(`touch:${user.id}`, 300, 60 * 60_000)) return NextResponse.json({ ok: true, throttled: true });

  const lead = await db.savedLead.findById({ where: { id: params.id, userId: user.id } });
  if (!lead) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const at = new Date().toISOString();
  await Promise.all([
    db.savedLead.update({ where: { id: lead.id, userId: user.id }, data: { last_activity_at: at } }).catch(() => {}),
    // The streak is personal: it counts for whoever made the call.
    recordActivity(actor.id, actor.timezone),
    limitsForUser(user).proCrm
      ? db.leadActivity.create({ userId: user.id, leadId: lead.id, type: kind }).catch(() => {})
      : Promise.resolve(),
  ]);
  return NextResponse.json({ ok: true, at });
}

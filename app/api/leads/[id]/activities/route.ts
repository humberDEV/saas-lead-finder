import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { getAccount } from "@/lib/team";
import { limitsForUser } from "@/lib/plans";
import { trackEvent } from "@/lib/events";
import { recordActivity } from "@/lib/streak";

const ACTIVITY_TYPES = ["call", "whatsapp", "email", "meeting", "note"] as const;

async function proUser() {
  const { userId } = await auth();
  if (!userId) return { error: new NextResponse("Unauthorized", { status: 401 }) };
  const user = await getAccount(userId).then((a) => a.account);
  if (!limitsForUser(user).proCrm) {
    return { user, error: NextResponse.json({ error: "pro_required", feature: "activity" }, { status: 403 }) };
  }
  return { user };
}

/** GET: activity timeline for one lead (Pro). */
export async function GET(_req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await proUser();
  if (error) return error;
  try {
    const activities = await db.leadActivity.findByLead({ userId: user.id, leadId: params.id });
    return NextResponse.json(activities);
  } catch {
    return new NextResponse("Internal Error", { status: 500 });
  }
}

/** POST { type, body?, outcome? }: log a touch on a lead (Pro). */
export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { user, error } = await proUser();
  if (error) {
    if (user) await trackEvent(user.id, "pro_feature_attempted", { feature: "activity", plan: user.plan, via: "api" });
    return error;
  }
  try {
    const { type, body } = await req.json();
    if (!ACTIVITY_TYPES.includes(type)) return NextResponse.json({ error: "invalid_type" }, { status: 400 });
    const lead = await db.savedLead.findById({ where: { id: params.id, userId: user.id } });
    if (!lead) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const activity = await db.leadActivity.create({
      userId: user.id,
      leadId: lead.id,
      type,
      body: typeof body === "string" && body.trim() ? body.trim().slice(0, 2000) : null,
    });
    await db.savedLead
      .update({ where: { id: lead.id, userId: user.id }, data: { last_activity_at: activity.createdAt } })
      .catch(() => {});
    await trackEvent(user.id, "activity_logged", { type, plan: user.plan });
    if (type !== "note") await recordActivity(user.id, user.timezone);
    return NextResponse.json(activity);
  } catch {
    return new NextResponse("Internal Error", { status: 500 });
  }
}

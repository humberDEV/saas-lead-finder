import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db, isTeamSchemaMissing } from "@/lib/db";
import { trackEvent } from "@/lib/events";
import { checkTeamInvite } from "@/lib/team";
import { getOrCreateUser } from "@/lib/tokens";

/** POST { token }: join the team behind an invite link. */
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.token !== "string") return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    const user = await getOrCreateUser(userId);
    const check = await checkTeamInvite(body.token, user);
    if (!check.ok) return NextResponse.json({ error: check.reason }, { status: 409 });
    await db.team.addMember(check.team.id, user.id);
    await trackEvent(check.team.ownerUserId, "team_member_joined", { memberId: user.id }).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isTeamSchemaMissing(error)) return NextResponse.json({ error: "unavailable" }, { status: 503 });
    // Unique violation: joined a team in the meantime.
    if ((error as { code?: string })?.code === "23505") return NextResponse.json({ error: "already_member" }, { status: 409 });
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

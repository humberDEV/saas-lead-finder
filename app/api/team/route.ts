import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db, isTeamSchemaMissing } from "@/lib/db";
import { trackEvent } from "@/lib/events";
import { TEAM_SEATS, hasTeams } from "@/lib/plans";
import { getAccount, newInviteToken } from "@/lib/team";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f-]{36}$/i;

function inviteUrl(request: Request, token: string, locale: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
  return `${base}/${locale}/join/${token}`;
}

/** GET: the team as the signed-in person sees it. Only the owner gets the invite link. */
export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const { account, actor, team, role } = await getAccount(userId);
    const locale = new URL(request.url).searchParams.get("locale") === "en" ? "en" : "es";
    if (!hasTeams(account.plan)) return NextResponse.json({ available: false, seats: TEAM_SEATS });
    const members = team ? await db.team.members(team.id) : [];
    return NextResponse.json({
      available: true,
      role: role ?? "owner",
      seats: TEAM_SEATS,
      actorId: actor.id,
      owner: { id: account.id, name: account.name, email: account.email },
      members,
      inviteUrl: role !== "member" && team ? inviteUrl(request, team.inviteToken, locale) : null,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (isTeamSchemaMissing(error)) return NextResponse.json({ available: false, unavailable: true, seats: TEAM_SEATS });
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

/** POST { action: "invite" | "rotate" }: owner only. Creates the team on first invite. */
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (body?.action !== "invite" && body?.action !== "rotate") return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    const { account, team, role } = await getAccount(userId);
    if (role === "member" || !hasTeams(account.plan)) return NextResponse.json({ error: "agency_required" }, { status: 403 });
    let current = team;
    if (!current) {
      current = await db.team.create(account.id, newInviteToken());
      await trackEvent(account.id, "team_invite_created").catch(() => {});
    } else if (body.action === "rotate") {
      current = await db.team.rotateToken(current.id, newInviteToken());
    }
    const locale = body.locale === "en" ? "en" : "es";
    return NextResponse.json({ inviteUrl: inviteUrl(request, current.inviteToken, locale) });
  } catch (error) {
    if (isTeamSchemaMissing(error)) return NextResponse.json({ error: "unavailable" }, { status: 503 });
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

/** DELETE { userId }: the owner removes a teammate, or a teammate leaves (their own id). */
export async function DELETE(request: Request) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (typeof body?.userId !== "string" || !UUID_RE.test(body.userId)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    const { actor, team, role } = await getAccount(userId);
    if (!team) return NextResponse.json({ error: "no_team" }, { status: 404 });
    const leaving = role === "member" && body.userId === actor.id;
    if (!leaving && role !== "owner") return NextResponse.json({ error: "forbidden" }, { status: 403 });
    await db.team.removeMember(team, body.userId);
    await trackEvent(team.ownerUserId, "team_member_removed", { leaving }).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (isTeamSchemaMissing(error)) return NextResponse.json({ error: "unavailable" }, { status: 503 });
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

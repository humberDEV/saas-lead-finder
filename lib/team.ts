import "server-only";

import { cache } from "react";
import { randomBytes } from "crypto";
import { db, isTeamSchemaMissing, type TeamRow } from "./db";
import { TEAM_SEATS, hasTeams } from "./plans";
import { getOrCreateUser } from "./tokens";

type User = Awaited<ReturnType<typeof getOrCreateUser>>;

export type Account = {
  /** The person signed in: their own name, prefs, streak and messages. */
  actor: User;
  /** Whose data and plan they work with: themselves, or the team owner for a teammate. */
  account: User;
  team: TeamRow | null;
  role: "owner" | "member" | null;
};

export function newInviteToken() {
  return randomBytes(18).toString("base64url");
}

/**
 * Resolves the account a signed-in person works on. A teammate of an active Agency team
 * works on the owner's account (portfolio, clients, quotes, searches). If the owner is no
 * longer on Agency, the teammate is back on their own account.
 * Without the teams SQL it behaves as before (everyone on their own account).
 */
export const getAccount = cache(async function getAccount(clerkId: string): Promise<Account> {
  const actor = await getOrCreateUser(clerkId);
  try {
    if (hasTeams(actor.plan)) {
      const team = await db.team.byOwner(actor.id);
      return { actor, account: actor, team, role: team ? "owner" : null };
    }
    const team = await db.team.membershipOf(actor.id);
    if (!team) return { actor, account: actor, team: null, role: null };
    const owner = await db.user.findUnique({ where: { id: team.ownerUserId } });
    if (!owner || !hasTeams(owner.plan)) return { actor, account: actor, team: null, role: null };
    return { actor, account: owner, team, role: "member" };
  } catch (error) {
    if (isTeamSchemaMissing(error)) return { actor, account: actor, team: null, role: null };
    throw error;
  }
});

export type InviteCheck =
  | { ok: true; team: TeamRow; owner: User; seatsLeft: number }
  | { ok: false; reason: "not_found" | "inactive" | "full" | "own_team" | "already_member" | "own_plan"; owner?: User | null };

/** Whether `user` can join the team behind `token`, and why not. */
export async function checkTeamInvite(token: string, user: User): Promise<InviteCheck> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return { ok: false, reason: "not_found" };
  const team = await db.team.byToken(token);
  if (!team) return { ok: false, reason: "not_found" };
  const owner = await db.user.findUnique({ where: { id: team.ownerUserId } });
  if (!owner || !hasTeams(owner.plan)) return { ok: false, reason: "inactive", owner };
  if (owner.id === user.id) return { ok: false, reason: "own_team", owner };
  const current = await db.team.membershipOf(user.id);
  if (current) return { ok: false, reason: current.id === team.id ? "already_member" : "already_member", owner };
  if (await db.team.byOwner(user.id)) return { ok: false, reason: "own_team", owner };
  // Someone paying their own plan would keep being charged while using the team's.
  if (user.plan !== "free" && user.stripeSubscriptionId) return { ok: false, reason: "own_plan", owner };
  const members = await db.team.members(team.id);
  const seatsLeft = TEAM_SEATS - 1 - members.length;
  if (seatsLeft <= 0) return { ok: false, reason: "full", owner };
  return { ok: true, team, owner, seatsLeft };
}

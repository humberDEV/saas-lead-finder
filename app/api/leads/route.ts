import { NextResponse } from "next/server";
import { db, OPEN_LEAD_STATUSES } from "@/lib/db";
import { auth } from "@clerk/nextjs/server";
import { getAccount } from "@/lib/team";
import { limitsForUser } from "@/lib/plans";
import { trackEvent } from "@/lib/events";
import { isSupportedCurrency } from "@/lib/currency";
import { recordActivity } from "@/lib/streak";

const VALID_STATUSES = ["PENDIENTE", "CONTACTADO", "EN_CONTACTO", "INTERESADO", "PROPUESTA", "NEGOCIACION", "CERRADO", "PERDIDO", "DESCARTADO"];
const MAX_DEAL_VALUE = 100_000_000;

function leadCapResponse(limit: number, open: number) {
  return NextResponse.json({ error: "lead_cap", limit, open }, { status: 403 });
}

export async function GET() {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  try {
    const user = await getAccount(userId).then((a) => a.account);
    if (user.plan === "free") return NextResponse.json([]);
    const leads = await db.savedLead.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(leads);
  } catch {
    return new NextResponse("Internal Error", { status: 500 });
  }
}

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  try {
    const body = await req.json();
    const {
      name, address, phone, score, status, notes,
      website, hasWebsite, hasWhatsapp, rating, reviewCount,
      suggestedMessage, temperature, scoreLabel, source, niche,
    } = body;

    const { account: user, actor, team } = await getAccount(userId);
    if (user.plan === "free") {
      return NextResponse.json({ error: "Necesitas un plan de pago para guardar leads." }, { status: 403 });
    }

    const limits = limitsForUser(user);
    const open = await db.savedLead.countOpen(user.id);
    if (limits.activeLeads >= 0 && open >= limits.activeLeads) {
      await trackEvent(user.id, "lead_cap_reached", { plan: user.plan, limit: limits.activeLeads, source: source ?? "search" });
      return leadCapResponse(limits.activeLeads, open);
    }

    const lead = await db.savedLead.create({
      data: {
        userId: user.id,
        name,
        address,
        phone,
        score,
        status: status || "PENDIENTE",
        notes,
        website,
        hasWebsite,
        hasWhatsapp,
        rating,
        reviewCount,
        suggestedMessage,
        temperature,
        scoreLabel,
        niche: typeof niche === "string" ? niche.slice(0, 80) : null,
        // In a team, whoever saves a lead takes care of it.
        assignedTo: team ? actor.id : null,
      },
    });

    await trackEvent(user.id, "lead_saved", { plan: user.plan, open: open + 1, limit: limits.activeLeads });

    return NextResponse.json({ ...lead, cap: { open: open + 1, limit: limits.activeLeads } });
  } catch {
    return new NextResponse("Internal Error", { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  try {
    const { leadId } = await req.json();
    const user = await getAccount(userId).then((a) => a.account);
    await db.savedLead.delete({ where: { id: leadId, userId: user.id } });
    return NextResponse.json({ ok: true });
  } catch {
    return new NextResponse("Internal Error", { status: 500 });
  }
}

/**
 * PATCH { leadId, status?, notes?, nextFollowUpAt?, dealValue?, dealCurrency? }
 * Follow-ups and deal values are Pro CRM: Go gets 403 { error: "pro_required", feature }.
 */
export async function PATCH(req: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  try {
    const body = await req.json();
    const { leadId, status, notes, nextFollowUpAt, dealValue, dealCurrency, assignedTo } = body;
    if (typeof leadId !== "string") return NextResponse.json({ error: "leadId required" }, { status: 400 });

    const { account: user, team } = await getAccount(userId);
    if (user.plan === "free") return NextResponse.json({ error: "upgrade_required" }, { status: 403 });
    const limits = limitsForUser(user);

    const current = await db.savedLead.findById({ where: { id: leadId, userId: user.id } });
    if (!current) return NextResponse.json({ error: "not_found" }, { status: 404 });

    const wantsFollowUp = nextFollowUpAt !== undefined;
    const wantsValue = dealValue !== undefined || dealCurrency !== undefined;
    if ((wantsFollowUp || wantsValue) && !limits.proCrm) {
      const feature = wantsFollowUp ? "follow_up" : "deal_value";
      await trackEvent(user.id, "pro_feature_attempted", { feature, plan: user.plan, via: "api" });
      return NextResponse.json({ error: "pro_required", feature }, { status: 403 });
    }

    const patch: Parameters<typeof db.savedLead.update>[0]["data"] = {};

    if (status !== undefined && VALID_STATUSES.includes(status) && status !== current.status) {
      const reopening = !OPEN_LEAD_STATUSES.includes(current.status) && OPEN_LEAD_STATUSES.includes(status);
      if (reopening && limits.activeLeads >= 0) {
        const open = await db.savedLead.countOpen(user.id);
        if (open >= limits.activeLeads) {
          await trackEvent(user.id, "lead_cap_reached", { plan: user.plan, limit: limits.activeLeads, source: "reopen" });
          return leadCapResponse(limits.activeLeads, open);
        }
      }
      patch.status = status;
      patch.stage_changed_at = new Date().toISOString();
      // Closing a lead clears its pending follow-up.
      if ((status === "CERRADO" || status === "DESCARTADO" || status === "PERDIDO") && current.nextFollowUpAt) patch.next_follow_up_at = null;
    }

    if (assignedTo !== undefined) {
      // Only to someone in this team (the owner or a teammate), or nobody.
      if (!team) return NextResponse.json({ error: "no_team" }, { status: 400 });
      if (assignedTo !== null) {
        const allowed = assignedTo === team.ownerUserId || (await db.team.members(team.id)).some((member) => member.id === assignedTo);
        if (!allowed) return NextResponse.json({ error: "invalid_assignee" }, { status: 400 });
      }
      patch.assigned_to = assignedTo;
    }

    if (notes !== undefined) patch.notes = typeof notes === "string" ? notes.slice(0, 5000) : null;

    if (wantsFollowUp) {
      if (nextFollowUpAt === null) patch.next_follow_up_at = null;
      else {
        const date = new Date(nextFollowUpAt);
        if (Number.isNaN(date.getTime())) return NextResponse.json({ error: "invalid_date" }, { status: 400 });
        patch.next_follow_up_at = date.toISOString();
      }
    }

    if (dealValue !== undefined) {
      if (dealValue === null || dealValue === "") patch.deal_value = null;
      else {
        const value = Number(dealValue);
        if (!Number.isFinite(value) || value < 0 || value > MAX_DEAL_VALUE) {
          return NextResponse.json({ error: "invalid_value" }, { status: 400 });
        }
        patch.deal_value = Math.round(value * 100) / 100;
      }
    }
    if (dealCurrency !== undefined) {
      if (!isSupportedCurrency(dealCurrency)) return NextResponse.json({ error: "invalid_currency" }, { status: 400 });
      patch.deal_currency = dealCurrency;
    }

    if (Object.keys(patch).length === 0) return NextResponse.json(current);

    const lead = await db.savedLead.update({ where: { id: leadId, userId: user.id }, data: patch });

    // Moving a lead forward is work: it counts for the streak.
    if (patch.status && patch.status !== "DESCARTADO" && patch.status !== "PERDIDO") await recordActivity(user.id, user.timezone);

    if (limits.proCrm && patch.status) {
      await db.leadActivity
        .create({ userId: user.id, leadId, type: "status", body: `${current.status}→${patch.status}` })
        .catch(() => {});
    }
    if (wantsFollowUp && patch.next_follow_up_at) {
      await trackEvent(user.id, "follow_up_set", { plan: user.plan });
    }
    if (dealValue !== undefined && patch.deal_value) {
      await trackEvent(user.id, "deal_value_set", { plan: user.plan, currency: lead.dealCurrency });
    }

    return NextResponse.json(lead);
  } catch {
    return new NextResponse("Internal Error", { status: 500 });
  }
}

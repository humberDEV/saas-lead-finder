import "server-only";

import { db, OPEN_LEAD_STATUSES } from "@/lib/db";
import { trackEvent } from "@/lib/events";
import { limitsForUser } from "@/lib/plans";
import { toNote } from "@/lib/score";
import { buildMessages, type MessagePrefs } from "@/lib/messages/library";
import { runSearch } from "@/lib/search-run";
import type { Account } from "@/lib/team";
import type { Place } from "@/types";

/**
 * What Huntly can do from ChatGPT or Claude. Same rules as the app: the account's plan and
 * searches (the owner's, for an Agency teammate), the person's own message tone and signature.
 * Every function returns plain data; the MCP route turns it into text for the assistant.
 */

export const LEAD_STATUSES = ["PENDIENTE", "CONTACTADO", "INTERESADO", "PROPUESTA", "NEGOCIACION", "CERRADO", "PERDIDO", "DESCARTADO"] as const;
export type LeadStatus = typeof LEAD_STATUSES[number];

export const STATUS_LABEL: Record<LeadStatus, string> = {
  PENDIENTE: "Nuevo, sin contactar",
  CONTACTADO: "Contactado, sin respuesta",
  INTERESADO: "Interesado",
  PROPUESTA: "Propuesta enviada",
  NEGOCIACION: "Negociación",
  CERRADO: "Ganado",
  PERDIDO: "Perdido",
  DESCARTADO: "Descartado",
};

export class ToolError extends Error {}

function prefsOf(actor: Account["actor"]): MessagePrefs {
  return { ...actor.messagePrefs, sender: actor.messagePrefs.sender || actor.name?.split(" ")[0] || null };
}

function assertPaid(account: Account["account"]) {
  if (account.plan === "free") throw new ToolError("Esta cuenta no tiene un plan activo de Huntly. Elige un plan en tryhuntly.com.");
}

function placeSummary(place: Place, index: number) {
  return {
    ref: index + 1,
    name: place.name,
    note: toNote(place.score),
    label: place.scoreLabel,
    hasWebsite: place.has_website,
    phone: place.phone,
    whatsapp: place.has_whatsapp,
    rating: place.rating ?? null,
    reviews: place.user_ratings_total ?? 0,
    address: place.address,
  };
}

/** Runs a search (spends one search only if it finds real opportunities). */
export async function searchBusinesses(acc: Account, input: { niche: string; city: string; limit?: number; locale?: "es" | "en" }) {
  assertPaid(acc.account);
  const result = await runSearch({ ...acc, niche: input.niche, city: input.city, locale: input.locale ?? "es", ip: `mcp:${acc.actor.id}` });
  if (!result.ok) throw new ToolError(result.error);
  const places = (result.results as Place[])
    .map((place, index) => ({ place, index }))
    .filter(({ place }) => place.phone && (!place.business_status || place.business_status === "OPERATIONAL"))
    .sort((a, b) => b.place.score - a.place.score);
  const limit = Math.min(Math.max(input.limit ?? 10, 1), 20);
  const fresh = await db.user.findUnique({ where: { id: acc.account.id } });
  await trackEvent(acc.actor.id, "mcp_tool_used", { tool: "search_businesses", cached: result.cached }).catch(() => {});
  return {
    searchId: result.historyId ?? null,
    cached: result.cached,
    found: result.results.length,
    opportunities: result.opportunityCount,
    searchesLeft: fresh ? fresh.tokens + fresh.bonusTokens : null,
    businesses: places.slice(0, limit).map(({ place, index }) => placeSummary(place, index)),
  };
}

/** Saves businesses from a search into the portfolio (Guardados). */
export async function saveBusinesses(acc: Account, input: { searchId: string; refs: number[]; niche?: string }) {
  assertPaid(acc.account);
  const history = await db.searchHistory.findById({ id: input.searchId, userId: acc.account.id });
  if (!history) throw new ToolError("No encuentro esa búsqueda. Haz una búsqueda nueva y usa su searchId.");
  const limits = limitsForUser(acc.account);
  let open = await db.savedLead.countOpen(acc.account.id);
  const saved: string[] = [];
  const skipped: string[] = [];
  for (const ref of input.refs.filter((value, i, all) => all.indexOf(value) === i).slice(0, 20)) {
    const place = history.results[ref - 1] as Place | undefined;
    if (!place) { skipped.push(`#${ref}: no existe en esa búsqueda`); continue; }
    if (limits.activeLeads >= 0 && open >= limits.activeLeads) { skipped.push(`${place.name}: cartera llena (${limits.activeLeads} abiertos en tu plan)`); continue; }
    await db.savedLead.create({
      data: {
        userId: acc.account.id,
        name: place.name, address: place.address, phone: place.phone, score: place.score, status: "PENDIENTE",
        website: place.website ?? null, hasWebsite: place.has_website, hasWhatsapp: place.has_whatsapp,
        rating: place.rating ?? 0, reviewCount: place.user_ratings_total ?? 0, suggestedMessage: place.suggestedMessage,
        temperature: place.temperature, scoreLabel: place.scoreLabel, niche: input.niche?.slice(0, 80) ?? null,
        assignedTo: acc.team ? acc.actor.id : null,
      },
    });
    open += 1;
    saved.push(place.name);
  }
  if (saved.length) await trackEvent(acc.actor.id, "lead_saved", { plan: acc.account.plan, via: "mcp", count: saved.length }).catch(() => {});
  return { saved, skipped };
}

type LeadRow = NonNullable<Awaited<ReturnType<typeof db.savedLead.findById>>>;

function leadSummary(lead: LeadRow) {
  return {
    id: lead.id,
    name: lead.name,
    status: STATUS_LABEL[lead.status as LeadStatus] ?? lead.status,
    note: toNote(lead.score),
    phone: lead.phone,
    nextFollowUp: lead.nextFollowUpAt,
    lastAttempt: lead.lastActivityAt,
    address: lead.address,
  };
}

/** Who to call today: due follow-ups first, then new leads by score. */
export async function whoToCallToday(acc: Account, input: { limit?: number; mine?: boolean }) {
  assertPaid(acc.account);
  const leads = (await db.savedLead.findMany({ where: { userId: acc.account.id } })) as LeadRow[];
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  const mine = (lead: LeadRow) => !input.mine || !acc.team || lead.assignedTo === acc.actor.id;
  const open = leads.filter((lead) => OPEN_LEAD_STATUSES.includes(lead.status) && lead.phone && mine(lead));
  const due = open
    .filter((lead) => lead.nextFollowUpAt && new Date(lead.nextFollowUpAt) <= endOfToday)
    .sort((a, b) => new Date(a.nextFollowUpAt!).getTime() - new Date(b.nextFollowUpAt!).getTime());
  const fresh = open
    .filter((lead) => lead.status === "PENDIENTE" && !due.includes(lead))
    .sort((a, b) => b.score - a.score);
  const limit = Math.min(Math.max(input.limit ?? 10, 1), 30);
  return {
    followUpsDue: due.slice(0, limit).map(leadSummary),
    newToCall: fresh.slice(0, Math.max(0, limit - Math.min(due.length, limit))).map(leadSummary),
    totalOpen: open.length,
  };
}

/** Finds one of the account's leads by id or by (part of) its name. */
async function findLead(acc: Account, query: string): Promise<LeadRow> {
  const q = query.trim();
  if (/^[0-9a-f-]{36}$/i.test(q)) {
    const byId = await db.savedLead.findById({ where: { id: q, userId: acc.account.id } });
    if (byId) return byId;
  }
  const leads = (await db.savedLead.findMany({ where: { userId: acc.account.id } })) as LeadRow[];
  const needle = q.toLocaleLowerCase("es");
  const exact = leads.filter((lead) => lead.name.toLocaleLowerCase("es") === needle);
  const matches = exact.length ? exact : leads.filter((lead) => lead.name.toLocaleLowerCase("es").includes(needle));
  if (matches.length === 1) return matches[0];
  if (!matches.length) throw new ToolError(`No hay ningún negocio guardado que se llame «${q}».`);
  throw new ToolError(`Hay varios negocios que coinciden con «${q}»: ${matches.slice(0, 8).map((lead) => `${lead.name} (id ${lead.id})`).join("; ")}. Usa el id.`);
}

/** Moves a lead to another stage (same rules as the app, including the Go cap). */
export async function updateLeadStatus(acc: Account, input: { lead: string; status: LeadStatus }) {
  assertPaid(acc.account);
  const lead = await findLead(acc, input.lead);
  if (lead.status === input.status) return { lead: leadSummary(lead), changed: false };
  const limits = limitsForUser(acc.account);
  const reopening = !OPEN_LEAD_STATUSES.includes(lead.status) && OPEN_LEAD_STATUSES.includes(input.status);
  if (reopening && limits.activeLeads >= 0 && (await db.savedLead.countOpen(acc.account.id)) >= limits.activeLeads) {
    throw new ToolError(`Tu cartera está llena (${limits.activeLeads} negocios abiertos en tu plan). Cierra o descarta alguno antes.`);
  }
  const closing = ["CERRADO", "DESCARTADO", "PERDIDO"].includes(input.status);
  const updated = await db.savedLead.update({
    where: { id: lead.id, userId: acc.account.id },
    data: { status: input.status, stage_changed_at: new Date().toISOString(), ...(closing && lead.nextFollowUpAt ? { next_follow_up_at: null } : {}) },
  });
  if (limits.proCrm) {
    await db.leadActivity.create({ userId: acc.account.id, leadId: lead.id, type: "status", body: `${lead.status}→${input.status}` }).catch(() => {});
  }
  await trackEvent(acc.actor.id, "mcp_tool_used", { tool: "update_lead_status", to: input.status }).catch(() => {});
  return { lead: leadSummary(updated as LeadRow), changed: true };
}

/** The WhatsApp message to send a lead now, in the person's tone, with a link that opens it. */
export async function prepareWhatsApp(acc: Account, input: { lead: string; locale?: "es" | "en" }) {
  assertPaid(acc.account);
  const lead = await findLead(acc, input.lead);
  const messages = buildMessages(
    { name: lead.name, address: lead.address, phone: lead.phone, rating: lead.rating, reviewCount: lead.reviewCount, hasWebsite: lead.hasWebsite, niche: lead.niche },
    prefsOf(acc.actor),
    input.locale ?? "es",
  );
  const text = lead.status === "CONTACTADO" || lead.lastActivityAt ? messages.whatsappFollowUp : messages.whatsappFirst;
  const phone = lead.phone?.replace(/[^0-9+]/g, "").replace(/^\+/, "") ?? "";
  return {
    lead: leadSummary(lead),
    message: text,
    whatsappLink: phone ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : null,
  };
}

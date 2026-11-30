export type Lead = {
  id: string;
  name: string;
  address: string;
  phone: string | null;
  score: number;
  status: string;
  notes: string | null;
  website: string | null;
  hasWebsite: boolean;
  hasWhatsapp: boolean;
  rating: number;
  reviewCount: number;
  suggestedMessage: string | null;
  temperature: string | null;
  scoreLabel: string | null;
  nextFollowUpAt?: string | null;
  dealValue?: number | null;
  dealCurrency?: string | null;
  lastActivityAt?: string | null;
  stageChangedAt?: string | null;
  /** Agency teams: user id of the teammate who takes care of it. */
  assignedTo?: string | null;
  createdAt: string;
};

export type Activity = {
  id: string;
  leadId: string;
  type: "call" | "whatsapp" | "email" | "meeting" | "note" | "status" | string;
  body: string | null;
  createdAt: string;
};

export type MessageTemplate = { id: string; name: string; body: string; createdAt: string };

export function isOpenStatus(status: Status): boolean {
  return status === "PENDIENTE" || status === "CONTACTADO" || status === "INTERESADO" || status === "PROPUESTA" || status === "NEGOCIACION";
}

/** Local-midnight day difference between a date and today (negative = overdue). */
export function daysFromToday(iso: string): number {
  const target = new Date(iso);
  const today = new Date();
  const a = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((a - b) / 86_400_000);
}

export function isDueToday(lead: Lead): boolean {
  return Boolean(lead.nextFollowUpAt) && daysFromToday(lead.nextFollowUpAt!) <= 0 && isOpenStatus(normalizeStatus(lead.status));
}

export function formatMoney(value: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale === "en" ? "en-US" : "es-ES", {
      style: "currency",
      currency,
      maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    }).format(value);
  } catch {
    return `${value} ${currency}`;
  }
}

/** Sum of values per currency (a user normally has one). */
export function sumByCurrency(leads: Lead[], fallback: string): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const lead of leads) {
    if (!lead.dealValue) continue;
    const currency = lead.dealCurrency || fallback;
    totals[currency] = (totals[currency] ?? 0) + lead.dealValue;
  }
  return totals;
}

/** City from a Google Places address ("Calle 1, 28001 Madrid, España" → "Madrid"). */
export function cityFromAddress(address: string): string {
  const parts = address.split(",").map((part) => part.trim()).filter(Boolean);
  const candidate = parts.length >= 2 ? parts[parts.length - 2] : parts[0] ?? "";
  return candidate.replace(/^\d{4,6}\s*/, "").trim();
}

/** Fills {nombre} / {name} and {ciudad} / {city} in a template. */
export function fillTemplate(body: string, lead: Pick<Lead, "name" | "address">): string {
  const city = cityFromAddress(lead.address);
  return body
    .replace(/\{(nombre|name)\}/gi, lead.name)
    .replace(/\{(ciudad|city)\}/gi, city);
}

/** Fire-and-forget product event from the browser (whitelisted server-side). */
export function trackClient(event: string, properties?: Record<string, unknown>) {
  fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event, properties }),
    keepalive: true,
  }).catch(() => {});
}

export const STATUSES = [
  "PENDIENTE",
  "CONTACTADO",
  "INTERESADO",
  "PROPUESTA",
  "NEGOCIACION",
  "CERRADO",
  "PERDIDO",
  "DESCARTADO",
] as const;

export type Status = (typeof STATUSES)[number];

const LEGACY_STATUS_MAP: Record<string, Status> = {
  EN_CONTACTO: "CONTACTADO",
};

export function normalizeStatus(status: string): Status {
  if (LEGACY_STATUS_MAP[status]) return LEGACY_STATUS_MAP[status];
  if ((STATUSES as readonly string[]).includes(status)) return status as Status;
  return "PENDIENTE";
}

/** Guardados: still to win over. */
export const PROSPECT_STATUSES: Status[] = ["PENDIENTE", "CONTACTADO"];
/** Clientes board, left to right. */
export const SALES_STATUSES: Status[] = ["INTERESADO", "PROPUESTA", "NEGOCIACION", "CERRADO"];
export const ACTIVE_STATUSES: Status[] = [...PROSPECT_STATUSES, ...SALES_STATUSES];

export function isProspect(status: Status) {
  return status === "PENDIENTE" || status === "CONTACTADO";
}

export function isSalesStage(status: Status) {
  return status === "INTERESADO" || status === "PROPUESTA" || status === "NEGOCIACION";
}

export const STATUS_LABEL_KEYS: Record<Status, string> = {
  PENDIENTE: "labelPending",
  CONTACTADO: "labelContacted",
  INTERESADO: "labelInterested",
  PROPUESTA: "labelProposal",
  NEGOCIACION: "labelNegotiation",
  CERRADO: "labelClosed",
  PERDIDO: "labelLost",
  DESCARTADO: "labelDiscarded",
};

/** Dot colour per stage (semantic tokens). */
export const STATUS_DOT: Record<Status, string> = {
  PENDIENTE: "bg-ink-faint",
  CONTACTADO: "bg-accent/60",
  INTERESADO: "bg-accent",
  PROPUESTA: "bg-warning",
  NEGOCIACION: "bg-caution",
  CERRADO: "bg-success",
  PERDIDO: "bg-danger/70",
  DESCARTADO: "bg-line",
};

/** Whole days since an ISO date (0 = today). */
export function daysSince(iso: string | null | undefined): number | null {
  if (!iso) return null;
  return Math.max(0, -daysFromToday(iso));
}

/** A contact happened (call or WhatsApp opened): counts for today's streak. */
export function touchStreak() {
  fetch("/api/streak", { method: "POST", keepalive: true })
    .then(() => window.dispatchEvent(new Event("huntly:streak")))
    .catch(() => {});
}

/** A contact with a known lead: streak + "last attempt" on the lead (+ history on Pro). */
export function touchLead(leadId: string, kind: "call" | "whatsapp") {
  fetch(`/api/leads/${leadId}/touch`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind }),
    keepalive: true,
  })
    .then(() => window.dispatchEvent(new CustomEvent("huntly:touch", { detail: { leadId, at: new Date().toISOString() } })))
    .then(() => window.dispatchEvent(new Event("huntly:streak")))
    .catch(() => {});
}

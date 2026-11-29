import {
  CheckCircle,
  Clock,
  Phone,
  ThumbsUp,
  XCircle,
  type LucideIcon,
} from "lucide-react";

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
  return status === "PENDIENTE" || status === "CONTACTADO" || status === "INTERESADO";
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
  "CERRADO",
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

export const ACTIVE_STATUSES: Status[] = [
  "PENDIENTE",
  "CONTACTADO",
  "INTERESADO",
  "CERRADO",
];

export const STATUS_LABEL_KEYS: Record<Status, string> = {
  PENDIENTE: "labelPending",
  CONTACTADO: "labelContacted",
  INTERESADO: "labelInterested",
  CERRADO: "labelClosed",
  DESCARTADO: "labelDiscarded",
};

export const STATUS_COLUMN_KEYS: Record<Status, string> = {
  PENDIENTE: "columnPending",
  CONTACTADO: "columnContacted",
  INTERESADO: "columnInterested",
  CERRADO: "columnAccepted",
  DESCARTADO: "labelDiscarded",
};

export const STATUS_EMPTY_KEYS: Partial<Record<Status, string>> = {
  PENDIENTE: "emptyPending",
  CONTACTADO: "emptyContacted",
  INTERESADO: "emptyInterested",
  CERRADO: "emptyAccepted",
};

export const STATUS_VISUAL: Record<
  Status,
  {
    color: string;
    border: string;
    bg: string;
    ring: string;
    Icon: LucideIcon;
  }
> = {
  PENDIENTE: {
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/10",
    ring: "ring-amber-500/20",
    Icon: Clock,
  },
  CONTACTADO: {
    color: "text-indigo-400",
    border: "border-indigo-500/30",
    bg: "bg-indigo-500/10",
    ring: "ring-indigo-500/20",
    Icon: Phone,
  },
  INTERESADO: {
    color: "text-sky-400",
    border: "border-sky-500/30",
    bg: "bg-sky-500/10",
    ring: "ring-sky-500/20",
    Icon: ThumbsUp,
  },
  CERRADO: {
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/10",
    ring: "ring-emerald-500/20",
    Icon: CheckCircle,
  },
  DESCARTADO: {
    color: "text-zinc-500",
    border: "border-zinc-700/80",
    bg: "bg-zinc-800/50",
    ring: "ring-zinc-600/30",
    Icon: XCircle,
  },
};

export function getNextActiveStatus(status: Status): Status | null {
  const idx = ACTIVE_STATUSES.indexOf(status);
  if (idx < 0 || idx >= ACTIVE_STATUSES.length - 1) return null;
  return ACTIVE_STATUSES[idx + 1];
}

export function scoreBadgeClass(temperature: string | null): string {
  if (temperature === "🟢") return "bg-emerald-500/15 text-emerald-400 border-emerald-500/25";
  if (temperature === "🟡") return "bg-amber-500/15 text-amber-400 border-amber-500/25";
  if (temperature === "🟠") return "bg-orange-500/15 text-orange-400 border-orange-500/25";
  return "bg-red-500/15 text-red-400 border-red-500/25";
}

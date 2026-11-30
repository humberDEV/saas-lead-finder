import { supabase } from "./supabase";
import { PLAN_LIMITS } from "./plans";
import { DEFAULT_BUSINESS, effectiveStatus, type BusinessProfile, type Quote, type QuoteContent } from "./quotes/model";

/** Escapa comodines de ILIKE para que el texto del usuario se compare literal. */
function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

// Re-export so existing imports still work
export { PLAN_LIMITS };

function toUser(row: any) {
  if (!row) return null;
  return {
    id: row.id,
    clerkId: row.clerk_id,
    email: row.email ?? null,
    name: row.name ?? null,
    tokens: row.tokens ?? 3,
    bonusTokens: row.bonus_tokens ?? 0,
    plan: row.plan ?? "free",
    tokensResetAt: row.tokens_reset_at ?? row.created_at,
    stripeCustomerId: row.stripe_customer_id ?? null,
    stripeSubscriptionId: row.stripe_subscription_id ?? null,
    searchesCount: row.searches_count ?? 0,
    firstSearchAt: row.first_search_at ?? null,
    lastSearchAt: row.last_search_at ?? null,
    firstLimitReachedAt: row.first_limit_reached_at ?? null,
    checkoutStartedAt: row.checkout_started_at ?? null,
    lastLoginAt: row.last_login_at ?? null,
    utmSource: row.utm_source ?? null,
    utmMedium: row.utm_medium ?? null,
    utmCampaign: row.utm_campaign ?? null,
    utmTerm: row.utm_term ?? null,
    referralCode: row.referral_code ?? null,
    referredBy: row.referred_by ?? null,
    /** "v1" = legacy terms kept by pre-Nov-2026 subscribers. Missing column/null = current terms. */
    pricingVersion: (row.pricing_version ?? "v2") as string,
    trialEndsAt: (row.trial_ends_at ?? null) as string | null,
    trialUsedAt: (row.trial_used_at ?? null) as string | null,
    billingInterval: (row.billing_interval === "annual" ? "annual" : "monthly") as "monthly" | "annual",
    timezone: (row.timezone ?? null) as string | null,
    /** Morning email (Pro, Agency) or Monday summary (Go). Missing column = on. */
    emailDigest: row.email_digest !== false,
    /** Opening messages: tone, what you sell and the name you sign with. */
    messagePrefs: {
      tone: (["cercano", "profesional", "directo"].includes(row.msg_tone) ? row.msg_tone : "cercano") as "cercano" | "profesional" | "directo",
      offer: { kind: (row.offer_kind === "custom" ? "custom" : "web") as "web" | "custom", text: (row.offer_text ?? null) as string | null },
      sender: (row.sender_name ?? null) as string | null,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toLead(row: any) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    address: row.address,
    phone: row.phone ?? null,
    score: row.score,
    status: row.status,
    notes: row.notes ?? null,
    website: row.website ?? null,
    hasWebsite: row.has_website ?? false,
    hasWhatsapp: row.has_whatsapp ?? false,
    rating: row.rating ?? 0,
    reviewCount: row.review_count ?? 0,
    suggestedMessage: row.suggested_message ?? null,
    temperature: row.temperature ?? null,
    scoreLabel: row.score_label ?? null,
    niche: (row.niche ?? null) as string | null,
    nextFollowUpAt: row.next_follow_up_at ?? null,
    dealValue: row.deal_value === null || row.deal_value === undefined ? null : Number(row.deal_value),
    dealCurrency: row.deal_currency ?? null,
    lastActivityAt: row.last_activity_at ?? null,
    stageChangedAt: row.stage_changed_at ?? row.updated_at ?? row.created_at,
    /** Agency teams: who takes care of this lead (a user id), or null. */
    assignedTo: (row.assigned_to ?? null) as string | null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toActivity(row: any) {
  if (!row) return null;
  return {
    id: row.id as string,
    leadId: row.lead_id as string,
    type: row.type as string,
    body: (row.body ?? null) as string | null,
    createdAt: row.created_at as string,
  };
}

function toTemplate(row: any) {
  if (!row) return null;
  return {
    id: row.id as string,
    name: row.name as string,
    body: row.body as string,
    createdAt: row.created_at as string,
  };
}

/** Lead statuses that count as open work (against the Go cap). */
export const OPEN_LEAD_STATUSES = ["PENDIENTE", "CONTACTADO", "EN_CONTACTO", "INTERESADO", "PROPUESTA", "NEGOCIACION"];

function toBusinessProfile(row: Record<string, any>): BusinessProfile {
  return {
    businessName: row.business_name, taxId: row.tax_id, email: row.email, phone: row.phone,
    address: row.address, logoUrl: row.logo_url, brandColor: row.brand_color, defaultTerms: row.default_terms,
    defaultValidityDays: row.default_validity_days, currency: row.currency, taxRate: Number(row.tax_rate),
  };
}

function toQuote(row: Record<string, any>): Quote {
  const validUntil = (row.valid_until as string).slice(0, 10);
  return {
    id: row.id, leadId: row.lead_id, number: row.number, publicToken: row.public_token, title: row.title,
    status: effectiveStatus({ status: row.status, validUntil, validTimezone: row.valid_timezone }),
    items: row.items, discount: Number(row.discount), taxRate: Number(row.tax_rate), currency: row.currency,
    notes: row.notes, terms: row.terms, validUntil, validTimezone: row.valid_timezone,
    customer: row.customer, business: row.business, revision: row.revision, rejectionCount: row.rejection_count,
    rejectionResolvedAt: row.rejection_resolved_at,
    sentAt: row.sent_at, viewedAt: row.viewed_at, acceptedAt: row.accepted_at, acceptedName: row.accepted_name,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

export function isQuoteSchemaMissing(error: unknown) {
  return ["42P01", "42703", "42883", "PGRST202", "PGRST205"].includes((error as { code?: string } | null)?.code ?? "");
}

export function isTeamSchemaMissing(error: unknown) {
  return ["42P01", "42703", "PGRST205", "PGRST200"].includes((error as { code?: string } | null)?.code ?? "");
}

export type TeamRow = { id: string; ownerUserId: string; inviteToken: string };
const toTeam = (row: Record<string, any>): TeamRow => ({ id: row.id, ownerUserId: row.owner_user_id, inviteToken: row.invite_token });

export const db = {
  businessProfile: {
    async get(userId: string) {
      const { data, error } = await supabase.from("business_profiles").select("*").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      return data ? toBusinessProfile(data) : null;
    },
    async save(userId: string, profile: BusinessProfile, logo: File | null) {
      const previous = await this.get(userId);
      let logoUrl = profile.logoUrl ? previous?.logoUrl ?? "" : "";
      let newPath: string | undefined;
      const bucket = supabase.storage.from("logos");
      if (logo) {
        const extension = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }[logo.type];
        newPath = `${userId}/${crypto.randomUUID()}.${extension}`;
        const uploaded = await bucket.upload(newPath, await logo.arrayBuffer(), { contentType: logo.type });
        if (uploaded.error) throw uploaded.error;
        logoUrl = bucket.getPublicUrl(newPath).data.publicUrl;
      }
      const { data, error } = await supabase.from("business_profiles").upsert({
        user_id: userId, business_name: profile.businessName, tax_id: profile.taxId, email: profile.email,
        phone: profile.phone, address: profile.address, logo_url: logoUrl, brand_color: profile.brandColor,
        default_terms: profile.defaultTerms, default_validity_days: profile.defaultValidityDays,
        currency: profile.currency, tax_rate: profile.taxRate, updated_at: new Date().toISOString(),
      }).select().single();
      if (error) {
        if (newPath) await bucket.remove([newPath]);
        throw error;
      }
      // Sent documents retain the original logo URL and therefore the original file.
      return toBusinessProfile(data);
    },
  },
  team: {
    async byOwner(ownerUserId: string) {
      const { data, error } = await supabase.from("teams").select("*").eq("owner_user_id", ownerUserId).maybeSingle();
      if (error) throw error;
      return data ? toTeam(data) : null;
    },
    async byToken(token: string) {
      const { data, error } = await supabase.from("teams").select("*").eq("invite_token", token).maybeSingle();
      if (error) throw error;
      return data ? toTeam(data) : null;
    },
    /** The team this user joined as a teammate (not as owner), or null. */
    async membershipOf(userId: string) {
      const { data, error } = await supabase.from("team_members").select("team_id, teams(*)").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      const team = (data as any)?.teams;
      return team ? toTeam(Array.isArray(team) ? team[0] : team) : null;
    },
    async members(teamId: string) {
      const { data, error } = await supabase.from("team_members").select("joined_at, users(id, name, email)").eq("team_id", teamId).order("joined_at");
      if (error) throw error;
      return (data ?? []).map((row: any) => {
        const user = Array.isArray(row.users) ? row.users[0] : row.users;
        return { id: user.id as string, name: (user.name ?? null) as string | null, email: (user.email ?? null) as string | null, joinedAt: row.joined_at as string };
      });
    },
    async create(ownerUserId: string, inviteToken: string) {
      const { data, error } = await supabase.from("teams").insert({ owner_user_id: ownerUserId, invite_token: inviteToken }).select().single();
      if (error) throw error;
      return toTeam(data);
    },
    async rotateToken(teamId: string, inviteToken: string) {
      const { data, error } = await supabase.from("teams").update({ invite_token: inviteToken }).eq("id", teamId).select().single();
      if (error) throw error;
      return toTeam(data);
    },
    async addMember(teamId: string, userId: string) {
      const { error } = await supabase.from("team_members").insert({ team_id: teamId, user_id: userId });
      if (error) throw error;
    },
    /** Removes a teammate and hands their leads back to nobody. */
    async removeMember(team: TeamRow, userId: string) {
      const { error } = await supabase.from("team_members").delete().eq("team_id", team.id).eq("user_id", userId);
      if (error) throw error;
      await supabase.from("saved_leads").update({ assigned_to: null }).eq("user_id", team.ownerUserId).eq("assigned_to", userId);
    },
  },
  quote: {
    async list(userId: string) {
      const { data, error } = await supabase.from("quotes").select("*").eq("user_id", userId).order("created_at", { ascending: false });
      if (error) throw error;
      return data.map(toQuote);
    },
    async get(userId: string, id: string) {
      const { data, error } = await supabase.from("quotes").select("*").eq("user_id", userId).eq("id", id).maybeSingle();
      if (error) throw error;
      return data ? toQuote(data) : null;
    },
    async create(userId: string, leadId: string, content: QuoteContent, business: BusinessProfile | null, validTimezone: string) {
      const { data, error } = await supabase.from("quotes").insert({
        user_id: userId, lead_id: leadId, title: content.title, items: content.items, discount: content.discount,
        tax_rate: content.taxRate, currency: content.currency, valid_until: content.validUntil, valid_timezone: validTimezone,
        notes: content.notes, terms: content.terms, customer: content.customer, business: business ?? DEFAULT_BUSINESS,
      }).select().single();
      if (error) throw error;
      return toQuote(data);
    },
    async ownerAction(userId: string, id: string, revision: number, action: string, activeLeadLimit: number, patch?: QuoteContent & { business: BusinessProfile }) {
      const { data, error } = await supabase.rpc("quote_owner_action", {
        p_user: userId, p_id: id, p_revision: revision, p_action: action, p_patch: { ...patch, activeLeadLimit },
      }).single<Record<string, unknown>>();
      if (error) throw error;
      return toQuote(data);
    },
    async publicGet(token: string) {
      const { data, error } = await supabase.from("quotes").select("*").eq("public_token", token).neq("status", "draft").maybeSingle();
      if (error) throw error;
      return data ? toQuote(data) : null;
    },
    async publicAction(token: string, action: "view" | "accept" | "reject", name?: string) {
      const { data, error } = await supabase.rpc("quote_public_action", { p_token: token, p_action: action, p_name: name ?? null });
      if (error) throw error;
      return { quote: toQuote(data.quote), userId: data.quote.user_id as string, changed: Boolean(data.changed), firstView: Boolean(data.first_view) };
    },
    async pendingAcceptances(userId: string, surface: "today" | "clients") {
      const field = surface === "clients" ? "celebrated_at" : "notified_at";
      const { data, error } = await supabase.from("quotes").select("id,customer").eq("user_id", userId).eq("status", "accepted")
        .is(field, null).order("accepted_at", { ascending: false }).limit(30);
      if (error) throw error;
      return data.map((row) => ({ id: row.id as string, name: row.customer.name as string }));
    },
    async acknowledge(userId: string, ids: string[], surface: "today" | "clients") {
      const field = surface === "clients" ? "celebrated_at" : "notified_at";
      const { data, error } = await supabase.from("quotes").update({ [field]: new Date().toISOString() })
        .eq("user_id", userId).eq("status", "accepted").is(field, null).in("id", ids).select("id");
      if (error) throw error;
      return data.length;
    },
  },
  user: {
    async findUnique({ where }: { where: { clerkId?: string; id?: string } }) {
      const column = where.clerkId ? "clerk_id" : "id";
      const value = where.clerkId ?? where.id;
      const { data } = await supabase
        .from("users")
        .select("*")
        .eq(column, value)
        .single();
      return toUser(data);
    },

    async create({ data }: { data: { clerkId: string; tokens?: number; email?: string; name?: string; referralCode?: string; referredBy?: string } }) {
      const { data: row, error } = await supabase
        .from("users")
        .insert({
          clerk_id: data.clerkId,
          email: data.email ?? null,
          name: data.name ?? null,
          tokens: data.tokens ?? 3,
          bonus_tokens: 0,
          plan: "free",
          tokens_reset_at: new Date().toISOString(),
          referral_code: data.referralCode ?? null,
          referred_by: data.referredBy ?? null,
        })
        .select()
        .single();
      if (error) throw error;
      return toUser(row)!;
    },

    async findByReferralCode(code: string) {
      const { data } = await supabase
        .from("users")
        .select("*")
        .eq("referral_code", code)
        .single();
      return toUser(data);
    },

    async findByStripeCustomerId(stripeCustomerId: string) {
      const { data } = await supabase
        .from("users")
        .select("*")
        .eq("stripe_customer_id", stripeCustomerId)
        .single();
      return toUser(data);
    },

    /** Best-effort: columns exist once docs/sql/2026-11-crm-plans.sql has run. */
    /** Best-effort profile fields that only exist once the phase-2 SQL has run. */
    async setPrefs(clerkId: string, data: { timezone?: string; email_digest?: boolean; msg_tone?: string; offer_kind?: string; offer_text?: string | null; sender_name?: string | null }) {
      const { error } = await supabase.from("users").update(data).eq("clerk_id", clerkId);
      if (error) console.error("[db] prefs not updated:", error.message);
    },

    async setBillingInterval(clerkId: string, interval: "monthly" | "annual") {
      const { error } = await supabase.from("users").update({ billing_interval: interval }).eq("clerk_id", clerkId);
      if (error) console.error("[db] billing_interval not updated:", error.message);
    },

    async setTrial(clerkId: string, data: { trial_ends_at?: string | null; trial_used_at?: string }) {
      const { error } = await supabase.from("users").update(data).eq("clerk_id", clerkId);
      if (error) console.error("[db] trial fields not updated:", error.message);
    },

    /** Best-effort: the column only exists once docs/sql/2026-11-crm-plans.sql has run. */
    async setPricingVersion(clerkId: string, version: "v1" | "v2") {
      const { error } = await supabase.from("users").update({ pricing_version: version }).eq("clerk_id", clerkId);
      if (error) console.error("[db] pricing_version not updated:", error.message);
    },

    async update({
      where,
      data,
    }: {
      where: { clerkId?: string; id?: string };
      data: {
        tokens?: { decrement: number } | number;
        bonus_tokens?: { increment: number } | { decrement: number } | number;
        plan?: string;
        email?: string;
        name?: string;
        tokens_reset_at?: string;
        stripe_customer_id?: string;
        stripe_subscription_id?: string | null;
        searches_count_increment?: boolean;
        first_search_at?: string;
        last_search_at?: string;
        first_limit_reached_at?: string;
        checkout_started_at?: string;
        last_login_at?: string;
        referral_code?: string;
        referred_by?: string | null;
      };
    }) {
      const column = where.clerkId ? "clerk_id" : "id";
      const value = where.clerkId ?? where.id;

      const patch: Record<string, any> = {};

      if (data.plan !== undefined) patch.plan = data.plan;
      if (data.email !== undefined) patch.email = data.email;
      if (data.name !== undefined) patch.name = data.name;
      if (data.tokens_reset_at !== undefined) patch.tokens_reset_at = data.tokens_reset_at;
      if (data.stripe_customer_id !== undefined) patch.stripe_customer_id = data.stripe_customer_id;
      if (data.stripe_subscription_id !== undefined) patch.stripe_subscription_id = data.stripe_subscription_id;
      if (data.first_search_at !== undefined) patch.first_search_at = data.first_search_at;
      if (data.last_search_at !== undefined) patch.last_search_at = data.last_search_at;
      if (data.first_limit_reached_at !== undefined) patch.first_limit_reached_at = data.first_limit_reached_at;
      if (data.checkout_started_at !== undefined) patch.checkout_started_at = data.checkout_started_at;
      if (data.last_login_at !== undefined) patch.last_login_at = data.last_login_at;

      // Handle searches_count increment
      if (data.searches_count_increment) {
        const { data: current } = await supabase
          .from("users")
          .select("searches_count")
          .eq(column, value)
          .single();
        patch.searches_count = (current?.searches_count ?? 0) + 1;
      }

      if (typeof data.tokens === "object" && data.tokens !== null && "decrement" in data.tokens) {
        const { data: current } = await supabase
          .from("users")
          .select("tokens")
          .eq(column, value)
          .single();
        patch.tokens = Math.max(0, (current?.tokens ?? 0) - data.tokens.decrement);
      } else if (typeof data.tokens === "number") {
        patch.tokens = data.tokens;
      }

      if (data.bonus_tokens !== undefined) {
        if (typeof data.bonus_tokens === "object" && data.bonus_tokens !== null) {
          const { data: current } = await supabase
            .from("users")
            .select("bonus_tokens")
            .eq(column, value)
            .single();
          const cur = current?.bonus_tokens ?? 0;
          if ("increment" in data.bonus_tokens) {
            patch.bonus_tokens = cur + data.bonus_tokens.increment;
          } else if ("decrement" in data.bonus_tokens) {
            patch.bonus_tokens = Math.max(0, cur - data.bonus_tokens.decrement);
          }
        } else if (typeof data.bonus_tokens === "number") {
          patch.bonus_tokens = data.bonus_tokens;
        }
      }

      if (data.referral_code !== undefined) patch.referral_code = data.referral_code;
      if (data.referred_by !== undefined) patch.referred_by = data.referred_by;

      const { data: row, error } = await supabase
        .from("users")
        .update(patch)
        .eq(column, value)
        .select()
        .single();
      if (error) throw error;
      return toUser(row)!;
    },
  },

  savedLead: {
    async findMany({
      where,
      orderBy,
    }: {
      where: { userId: string };
      orderBy?: { createdAt: "asc" | "desc" };
    }) {
      let query = supabase
        .from("saved_leads")
        .select("*")
        .eq("user_id", where.userId);

      if (orderBy?.createdAt === "desc") {
        query = query.order("created_at", { ascending: false });
      } else if (orderBy?.createdAt === "asc") {
        query = query.order("created_at", { ascending: true });
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).map(toLead);
    },

    async create({
      data,
    }: {
      data: {
        userId: string;
        name: string;
        address: string;
        phone?: string | null;
        score: number;
        status?: string;
        notes?: string | null;
        website?: string | null;
        hasWebsite?: boolean;
        hasWhatsapp?: boolean;
        rating?: number;
        reviewCount?: number;
        suggestedMessage?: string | null;
        temperature?: string | null;
        scoreLabel?: string | null;
        niche?: string | null;
        assignedTo?: string | null;
      };
    }) {
      const base = {
          user_id: data.userId,
          name: data.name,
          address: data.address,
          phone: data.phone ?? null,
          score: data.score,
          status: data.status ?? "PENDIENTE",
          notes: data.notes ?? null,
          website: data.website ?? null,
          has_website: data.hasWebsite ?? false,
          has_whatsapp: data.hasWhatsapp ?? false,
          rating: data.rating ?? 0,
          review_count: data.reviewCount ?? 0,
          suggested_message: data.suggestedMessage ?? null,
          temperature: data.temperature ?? null,
          score_label: data.scoreLabel ?? null,
      };
      let { data: row, error } = await supabase.from("saved_leads")
        .insert({ ...base, niche: data.niche ?? null, ...(data.assignedTo ? { assigned_to: data.assignedTo } : {}) }).select().single();
      // Before the teams SQL, assigned_to doesn't exist: retry without it.
      if (error && data.assignedTo && /column|schema cache/i.test(error.message)) ({ data: row, error } = await supabase.from("saved_leads").insert({ ...base, niche: data.niche ?? null }).select().single());
      // Before the phase-4 SQL the niche column doesn't exist: save without it.
      if (error && /column|schema cache/i.test(error.message)) ({ data: row, error } = await supabase.from("saved_leads").insert(base).select().single());
      if (error) throw error;
      return toLead(row)!;
    },

    async findById({ where }: { where: { id: string; userId: string } }) {
      const { data } = await supabase
        .from("saved_leads")
        .select("*")
        .eq("id", where.id)
        .eq("user_id", where.userId)
        .maybeSingle();
      return toLead(data);
    },

    async countOpen(userId: string): Promise<number> {
      const { count, error } = await supabase
        .from("saved_leads")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .in("status", OPEN_LEAD_STATUSES);
      if (error) throw error;
      return count ?? 0;
    },

    async update({
      where,
      data,
    }: {
      where: { id: string; userId: string };
      data: {
        status?: string;
        notes?: string | null;
        next_follow_up_at?: string | null;
        deal_value?: number | null;
        deal_currency?: string | null;
        last_activity_at?: string;
        stage_changed_at?: string;
        assigned_to?: string | null;
      };
    }) {
      const run = (patch: Record<string, unknown>) =>
        supabase.from("saved_leads").update(patch).eq("id", where.id).eq("user_id", where.userId).select().single();
      let { data: row, error } = await run(data);
      // Before the CRM SQL has run, the newer columns don't exist: keep the core change.
      if (error && /column|schema cache/i.test(error.message)) {
        const { stage_changed_at, last_activity_at, assigned_to, ...core } = data;
        void stage_changed_at; void last_activity_at; void assigned_to;
        ({ data: row, error } = await run(core));
      }
      if (error) throw error;
      return toLead(row)!;
    },

    async delete({ where }: { where: { id: string; userId: string } }) {
      const { error } = await supabase
        .from("saved_leads")
        .delete()
        .eq("id", where.id)
        .eq("user_id", where.userId);
      if (error) throw error;
    },
  },

  leadActivity: {
    async create(data: { userId: string; leadId: string; type: string; body?: string | null }) {
      const { data: row, error } = await supabase
        .from("lead_activities")
        .insert({ user_id: data.userId, lead_id: data.leadId, type: data.type, body: data.body ?? null })
        .select()
        .single();
      if (error) throw error;
      return toActivity(row)!;
    },

    async findByLead({ userId, leadId }: { userId: string; leadId: string }) {
      const { data, error } = await supabase
        .from("lead_activities")
        .select("*")
        .eq("user_id", userId)
        .eq("lead_id", leadId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []).map(toActivity).filter(Boolean) as NonNullable<ReturnType<typeof toActivity>>[];
    },

    async findSince({ userId, since }: { userId: string; since: string }) {
      const { data, error } = await supabase
        .from("lead_activities")
        .select("type, body, created_at")
        .eq("user_id", userId)
        .gte("created_at", since);
      if (error) throw error;
      return (data ?? []) as { type: string; body: string | null; created_at: string }[];
    },
  },

  messageTemplate: {
    async findMany(userId: string) {
      const { data, error } = await supabase
        .from("message_templates")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []).map(toTemplate).filter(Boolean) as NonNullable<ReturnType<typeof toTemplate>>[];
    },

    async create(data: { userId: string; name: string; body: string }) {
      const { data: row, error } = await supabase
        .from("message_templates")
        .insert({ user_id: data.userId, name: data.name, body: data.body })
        .select()
        .single();
      if (error) throw error;
      return toTemplate(row)!;
    },

    async update({ id, userId, name, body }: { id: string; userId: string; name: string; body: string }) {
      const { data: row, error } = await supabase
        .from("message_templates")
        .update({ name, body, updated_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", userId)
        .select()
        .single();
      if (error) throw error;
      return toTemplate(row)!;
    },

    async delete({ id, userId }: { id: string; userId: string }) {
      const { error } = await supabase.from("message_templates").delete().eq("id", id).eq("user_id", userId);
      if (error) throw error;
    },
  },

  searchHistory: {
    async findById({ id, userId }: { id: string; userId: string }) {
      const { data } = await supabase
        .from("search_history")
        .select("id, results")
        .eq("id", id)
        .eq("user_id", userId)
        .maybeSingle();
      return data as { id: string; results: any[] } | null;
    },

    /** Appends results to a user's history row (the "see more" page). Returns the new list. */
    async appendResults({ id, userId, results }: { id: string; userId: string; results: any[] }) {
      const { data: row, error } = await supabase
        .from("search_history")
        .select("results")
        .eq("id", id)
        .eq("user_id", userId)
        .single();
      if (error || !row) throw error ?? new Error("history not found");
      const merged = [...((row.results as any[]) ?? []), ...results];
      const { error: updateError } = await supabase
        .from("search_history")
        .update({ results: merged, result_count: merged.length })
        .eq("id", id)
        .eq("user_id", userId);
      if (updateError) throw updateError;
      return merged;
    },

    /** Returns the most recent cached search for this user+niche+city within `withinDays` days, or null */
    async findRecent({
      where,
    }: {
      where: { userId: string; niche: string; city: string; withinDays: number };
    }) {
      const since = new Date(
        Date.now() - where.withinDays * 24 * 60 * 60 * 1000
      ).toISOString();

      const { data } = await supabase
        .from("search_history")
        .select("results, result_count, created_at")
        .eq("user_id", where.userId)
        .ilike("niche", escapeLike(where.niche))
        .ilike("city", escapeLike(where.city))
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      return data ?? null;
    },

    async create({
      data,
    }: {
      data: {
        userId: string;
        niche: string;
        city: string;
        results: any[];
        resultCount: number;
      };
    }): Promise<string> {
      const { data: row, error } = await supabase
        .from("search_history")
        .insert({
          user_id: data.userId,
          niche: data.niche,
          city: data.city,
          results: data.results,
          result_count: data.resultCount,
        })
        .select("id")
        .single();
      if (error) throw error;
      return row.id as string;
    },

    async findByUser({
      userId,
      limit = 20,
    }: {
      userId: string;
      limit?: number;
    }) {
      const { data, error } = await supabase
        .from("search_history")
        .select("id, niche, city, result_count, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data ?? [];
    },
  },

  referral: {
    async create({ referrerUserId, referredUserId }: { referrerUserId: string; referredUserId: string }) {
      const { error } = await supabase.from("referrals").insert({
        referrer_user_id: referrerUserId,
        referred_user_id: referredUserId,
        status: "signed_up",
      });
      if (error) throw error;
    },

    /** Returns the unpaid referral for a given referred user, or null. */
    async findUnpaidByReferredUser(referredUserId: string) {
      const { data } = await supabase
        .from("referrals")
        .select("*")
        .eq("referred_user_id", referredUserId)
        .eq("status", "signed_up")
        .single();
      if (!data) return null;
      return {
        id: data.id as string,
        referrerUserId: data.referrer_user_id as string,
        referredUserId: data.referred_user_id as string,
        status: data.status as string,
        createdAt: data.created_at as string,
      };
    },

    async markPaid(id: string) {
      await supabase
        .from("referrals")
        .update({ status: "paid", rewarded_at: new Date().toISOString() })
        .eq("id", id);
    },

    async statsByReferrer(referrerUserId: string) {
      const { data } = await supabase
        .from("referrals")
        .select("status")
        .eq("referrer_user_id", referrerUserId);
      const rows = data ?? [];
      return {
        total: rows.length,
        paid: rows.filter((r) => r.status === "paid").length,
        pending: rows.filter((r) => r.status === "signed_up").length,
      };
    },
  },
};

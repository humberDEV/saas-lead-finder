-- Huntly · fase 5. Ejecutar después de 2026-11-crm-plans.sql, antes del despliegue.
-- Idempotente. No modifica las condiciones de los planes ni datos existentes.
BEGIN;
CREATE TABLE IF NOT EXISTS business_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  business_name text NOT NULL DEFAULT '', tax_id text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '', phone text NOT NULL DEFAULT '', address text NOT NULL DEFAULT '',
  logo_url text NOT NULL DEFAULT '', brand_color text NOT NULL DEFAULT '#5b36e6' CHECK (brand_color ~ '^#[0-9a-fA-F]{6}$'),
  default_terms text NOT NULL DEFAULT '', default_validity_days integer NOT NULL DEFAULT 15 CHECK (default_validity_days BETWEEN 1 AND 365),
  currency text NOT NULL DEFAULT 'EUR', tax_rate numeric(5,2) NOT NULL DEFAULT 21 CHECK (tax_rate BETWEEN 0 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS quote_counters (
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  year integer NOT NULL, value integer NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, year)
);
CREATE TABLE IF NOT EXISTS quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lead_id uuid REFERENCES saved_leads(id) ON DELETE SET NULL,
  number text NOT NULL, public_token text NOT NULL UNIQUE DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','viewed','accepted','rejected','expired')),
  title text NOT NULL, items jsonb NOT NULL DEFAULT '[]' CHECK (jsonb_typeof(items) = 'array'),
  discount numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount >= 0), tax_rate numeric(5,2) NOT NULL DEFAULT 21 CHECK (tax_rate BETWEEN 0 AND 100),
  currency text NOT NULL DEFAULT 'EUR', notes text NOT NULL DEFAULT '', terms text NOT NULL DEFAULT '', valid_until date NOT NULL, valid_timezone text NOT NULL DEFAULT 'UTC',
  customer jsonb NOT NULL, business jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1, rejection_count integer NOT NULL DEFAULT 0, rejection_resolved_at timestamptz,
  sent_at timestamptz, viewed_at timestamptz, accepted_at timestamptz, accepted_name text,
  notified_at timestamptz, celebrated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, number)
);
CREATE INDEX IF NOT EXISTS quotes_user_created_idx ON quotes(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS quotes_lead_idx ON quotes(lead_id);
CREATE INDEX IF NOT EXISTS quotes_accepted_idx ON quotes(user_id, accepted_at DESC) WHERE status = 'accepted';

-- Invoker functions: only service_role may call them. All transitions and CRM updates
-- are one transaction; row locks serialize concurrent send/accept/reject/edit requests.
CREATE OR REPLACE FUNCTION quote_number() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE seq integer; yr integer := extract(year FROM now());
BEGIN
  IF NEW.lead_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM saved_leads WHERE id = NEW.lead_id AND user_id = NEW.user_id) THEN
    RAISE EXCEPTION 'lead_not_found';
  END IF;
  INSERT INTO quote_counters(user_id, year, value) VALUES (NEW.user_id, yr, 1)
    ON CONFLICT (user_id, year) DO UPDATE SET value = quote_counters.value + 1 RETURNING value INTO seq;
  NEW.number := yr::text || '-' || lpad(seq::text, greatest(3, length(seq::text)), '0');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS quotes_number ON quotes;
CREATE TRIGGER quotes_number BEFORE INSERT ON quotes FOR EACH ROW EXECUTE FUNCTION quote_number();

CREATE OR REPLACE FUNCTION quote_total(q quotes) RETURNS numeric LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT round((s - q.discount) * (1 + q.tax_rate / 100), 2) FROM
    (SELECT coalesce(sum(round((i->>'qty')::numeric * (i->>'unit_price')::numeric, 2)), 0) s FROM jsonb_array_elements(q.items) i) x;
$$;

CREATE OR REPLACE FUNCTION quote_owner_action(p_user uuid, p_id uuid, p_revision integer, p_action text, p_patch jsonb DEFAULT '{}'::jsonb)
RETURNS quotes LANGUAGE plpgsql SET search_path = public AS $$
DECLARE q quotes; next_status text; lead_status text; open_limit integer := coalesce((p_patch->>'activeLeadLimit')::integer, -1);
BEGIN
  SELECT * INTO q FROM quotes WHERE id = p_id AND user_id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF q.revision <> p_revision THEN RAISE EXCEPTION 'conflict'; END IF;
  IF open_limit >= 0 AND p_action IN ('send','negotiate') THEN
    SELECT status INTO lead_status FROM saved_leads WHERE id = q.lead_id AND user_id = q.user_id FOR UPDATE;
    IF lead_status IN ('PERDIDO','DESCARTADO') AND (
      SELECT count(*) FROM saved_leads WHERE user_id = q.user_id
        AND status IN ('PENDIENTE','CONTACTADO','EN_CONTACTO','INTERESADO','PROPUESTA','NEGOCIACION')
    ) >= open_limit THEN RAISE EXCEPTION 'lead_cap'; END IF;
  END IF;
  IF p_action IN ('save', 'send') THEN
    IF q.status <> 'draft' THEN RAISE EXCEPTION 'locked'; END IF;
    IF p_action = 'send' AND ((p_patch->>'validUntil')::date < (now() AT TIME ZONE q.valid_timezone)::date
      OR jsonb_array_length(p_patch->'items') = 0 OR coalesce(p_patch->'business'->>'businessName', '') = '') THEN
      RAISE EXCEPTION 'invalid';
    END IF;
    UPDATE quotes SET title = p_patch->>'title', items = p_patch->'items', discount = (p_patch->>'discount')::numeric,
      tax_rate = (p_patch->>'taxRate')::numeric, currency = p_patch->>'currency', notes = p_patch->>'notes', terms = p_patch->>'terms',
      valid_until = (p_patch->>'validUntil')::date, customer = p_patch->'customer', business = p_patch->'business',
      status = CASE WHEN p_action = 'send' THEN 'sent' ELSE 'draft' END,
      sent_at = CASE WHEN p_action = 'send' THEN now() ELSE NULL END,
      revision = revision + 1, updated_at = now() WHERE id = q.id RETURNING * INTO q;
    IF p_action = 'send' THEN
      UPDATE saved_leads SET status = 'PROPUESTA', deal_value = quote_total(q), deal_currency = q.currency,
        stage_changed_at = CASE WHEN status = 'PROPUESTA' THEN stage_changed_at ELSE now() END, updated_at = now()
        WHERE id = q.lead_id AND user_id = q.user_id AND status <> 'CERRADO';
    END IF;
  ELSIF p_action = 'revise' THEN
    IF q.status = 'accepted' OR q.status = 'draft' THEN RAISE EXCEPTION 'locked'; END IF;
    UPDATE quotes SET status = 'draft', public_token = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), sent_at = NULL, viewed_at = NULL,
      rejection_resolved_at = CASE WHEN status = 'rejected' THEN now() ELSE rejection_resolved_at END,
      revision = revision + 1, updated_at = now() WHERE id = q.id RETURNING * INTO q;
  ELSIF p_action IN ('negotiate','lost','keep') THEN
    IF q.status <> 'rejected' OR q.rejection_resolved_at IS NOT NULL THEN RAISE EXCEPTION 'locked'; END IF;
    IF p_action = 'lost' AND q.rejection_count < 2 THEN RAISE EXCEPTION 'invalid'; END IF;
    next_status := CASE p_action WHEN 'negotiate' THEN 'NEGOCIACION' WHEN 'lost' THEN 'PERDIDO' ELSE NULL END;
    IF next_status IS NOT NULL THEN
      UPDATE saved_leads SET status = next_status, stage_changed_at = now(), updated_at = now()
        WHERE id = q.lead_id AND user_id = q.user_id AND status <> 'CERRADO';
    END IF;
    UPDATE quotes SET rejection_resolved_at = now(), revision = revision + 1, updated_at = now() WHERE id = q.id RETURNING * INTO q;
  ELSE RAISE EXCEPTION 'invalid'; END IF;
  RETURN q;
END $$;

CREATE OR REPLACE FUNCTION quote_public_action(p_token text, p_action text, p_name text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE q quotes; changed boolean := false; first_view boolean := false;
BEGIN
  SELECT * INTO q FROM quotes WHERE public_token = p_token AND status <> 'draft' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'not_found'; END IF;
  IF q.status IN ('sent','viewed') AND q.valid_until < (now() AT TIME ZONE q.valid_timezone)::date THEN
    UPDATE quotes SET status = 'expired', revision = revision + 1, updated_at = now() WHERE id = q.id RETURNING * INTO q;
  END IF;
  IF q.status = 'expired' THEN RETURN jsonb_build_object('quote', to_jsonb(q), 'changed', false, 'first_view', false); END IF;
  IF p_action = 'view' THEN
    IF q.status = 'sent' THEN
      UPDATE quotes SET status = 'viewed', viewed_at = coalesce(viewed_at, now()), updated_at = now() WHERE id = q.id RETURNING * INTO q;
      changed := true;
      first_view := true;
    END IF;
  ELSIF p_action IN ('accept','reject') THEN
    IF q.status NOT IN ('sent','viewed') THEN RAISE EXCEPTION 'locked'; END IF;
    first_view := q.viewed_at IS NULL;
    IF p_action = 'accept' AND (length(trim(coalesce(p_name, ''))) < 2 OR length(p_name) > 160) THEN RAISE EXCEPTION 'invalid'; END IF;
    UPDATE quotes SET status = CASE p_action WHEN 'accept' THEN 'accepted' ELSE 'rejected' END,
      viewed_at = coalesce(viewed_at, now()), accepted_at = CASE WHEN p_action = 'accept' THEN now() ELSE NULL END,
      accepted_name = CASE WHEN p_action = 'accept' THEN trim(p_name) ELSE NULL END,
      rejection_count = rejection_count + CASE WHEN p_action = 'reject' THEN 1 ELSE 0 END,
      rejection_resolved_at = NULL, revision = revision + 1, updated_at = now() WHERE id = q.id RETURNING * INTO q;
    changed := true;
    IF p_action = 'accept' THEN
      UPDATE saved_leads SET status = 'CERRADO', deal_value = quote_total(q), deal_currency = q.currency, stage_changed_at = now(), updated_at = now()
        WHERE id = q.lead_id AND user_id = q.user_id;
    END IF;
  ELSE RAISE EXCEPTION 'invalid'; END IF;
  RETURN jsonb_build_object('quote', to_jsonb(q), 'changed', changed, 'first_view', first_view);
END $$;

ALTER TABLE business_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE quote_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;
-- No permissive policies: browsers have no direct table or RPC access. Clerk is
-- authorized by the app; Supabase service_role is required in server env vars.
REVOKE ALL ON business_profiles, quote_counters, quotes FROM anon, authenticated;
GRANT ALL ON business_profiles, quote_counters, quotes TO service_role;
REVOKE ALL ON FUNCTION quote_number(), quote_total(quotes), quote_owner_action(uuid, uuid, integer, text, jsonb), quote_public_action(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION quote_number(), quote_total(quotes), quote_owner_action(uuid, uuid, integer, text, jsonb), quote_public_action(text, text, text) TO service_role;

INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
VALUES ('logos', 'logos', true, 2097152, ARRAY['image/png','image/jpeg','image/webp'])
ON CONFLICT (id) DO NOTHING;
-- Uploads go through the authenticated server endpoint. No public write policy.
COMMIT;

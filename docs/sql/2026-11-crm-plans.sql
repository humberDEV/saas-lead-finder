-- ============================================================
-- Huntly · planes nov 2026 + CRM Pro + product_events
-- Ejecutar en: Supabase → SQL Editor, ANTES de desplegar el código.
-- Es idempotente: se puede ejecutar más de una vez.
-- ============================================================

-- ── 0. Comprobación previa: suscriptores que se quedan en legacy ──
-- Debe salir el número de clientes de pago actuales (≈14–16).
SELECT plan, count(*) AS usuarios
FROM users
WHERE plan <> 'free' AND stripe_subscription_id IS NOT NULL
GROUP BY plan;

-- ── 1. Condiciones legacy por usuario ─────────────────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS pricing_version text;

-- Los suscriptores actuales mantienen sus condiciones (Go 100/10, Pro 250/ilimitadas).
-- Solo toca a quien aún no tiene versión: volver a ejecutar no cambia a nadie.
UPDATE users
SET pricing_version = 'v1'
WHERE plan <> 'free'
  AND stripe_subscription_id IS NOT NULL
  AND pricing_version IS NULL;

-- Todos los demás (y los nuevos) están en condiciones actuales.
UPDATE users SET pricing_version = 'v2' WHERE pricing_version IS NULL;
ALTER TABLE users ALTER COLUMN pricing_version SET DEFAULT 'v2';

-- ── 1b. Prueba gratis de 7 días con tarjeta ───────────────────
-- trial_ends_at: fin de la prueba en curso (NULL si no está en prueba).
-- trial_used_at: cuándo empezó su única prueba (una por cuenta).
ALTER TABLE users ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS trial_used_at timestamptz;
-- Quien ya paga o pagó no tiene prueba.
UPDATE users SET trial_used_at = coalesce(trial_used_at, now())
WHERE stripe_subscription_id IS NOT NULL;

-- ── 1c. Facturación mensual o anual ───────────────────────────
-- Los planes anuales se cobran una vez al año; la app recarga sus búsquedas cada 30 días.
ALTER TABLE users ADD COLUMN IF NOT EXISTS billing_interval text NOT NULL DEFAULT 'monthly';

-- ── 1d. Hoy: zona horaria, email de la mañana y racha ─────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS timezone text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_digest boolean NOT NULL DEFAULT true;

-- Un registro por usuario y día local con al menos un contacto (llamada, WhatsApp, cambio de etapa).
CREATE TABLE IF NOT EXISTS daily_activity (
  user_id  uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day      date NOT NULL,
  actions  integer NOT NULL DEFAULT 1,
  PRIMARY KEY (user_id, day)
);

-- ── 1e. Mensajes: tono, a qué te dedicas y tu nombre ──────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS msg_tone text NOT NULL DEFAULT 'cercano';
ALTER TABLE users ADD COLUMN IF NOT EXISTS offer_kind text NOT NULL DEFAULT 'web';
ALTER TABLE users ADD COLUMN IF NOT EXISTS offer_text text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS sender_name text;
-- Nicho del negocio (de la búsqueda) para elegir mensajes y guiones.
ALTER TABLE saved_leads ADD COLUMN IF NOT EXISTS niche text;

-- ── 2. CRM: seguimiento y valor por oportunidad ───────────────
ALTER TABLE saved_leads ADD COLUMN IF NOT EXISTS next_follow_up_at timestamptz;
ALTER TABLE saved_leads ADD COLUMN IF NOT EXISTS deal_value numeric(14,2);
ALTER TABLE saved_leads ADD COLUMN IF NOT EXISTS deal_currency text;
ALTER TABLE saved_leads ADD COLUMN IF NOT EXISTS last_activity_at timestamptz;
-- Cuándo entró en su etapa actual (para "lleva N días en Propuesta").
ALTER TABLE saved_leads ADD COLUMN IF NOT EXISTS stage_changed_at timestamptz;
UPDATE saved_leads SET stage_changed_at = created_at WHERE stage_changed_at IS NULL;
-- Etapas nuevas del tablero Clientes: PROPUESTA, NEGOCIACION, PERDIDO (status es texto libre).
UPDATE saved_leads SET status = 'CONTACTADO' WHERE status = 'EN_CONTACTO';

CREATE INDEX IF NOT EXISTS saved_leads_user_status_idx ON saved_leads (user_id, status);
CREATE INDEX IF NOT EXISTS saved_leads_user_follow_up_idx
  ON saved_leads (user_id, next_follow_up_at)
  WHERE next_follow_up_at IS NOT NULL;

-- ── 3. Historial de actividad por lead ────────────────────────
CREATE TABLE IF NOT EXISTS lead_activities (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lead_id     uuid NOT NULL REFERENCES saved_leads(id) ON DELETE CASCADE,
  type        text NOT NULL CHECK (type IN ('call','whatsapp','email','meeting','note','status')),
  body        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lead_activities_lead_idx ON lead_activities (lead_id, created_at DESC);
CREATE INDEX IF NOT EXISTS lead_activities_user_idx ON lead_activities (user_id, created_at DESC);

-- ── 4. Plantillas de mensaje ──────────────────────────────────
CREATE TABLE IF NOT EXISTS message_templates (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        text NOT NULL,
  body        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS message_templates_user_idx ON message_templates (user_id);

-- ── 5. product_events (analítica, solo inserciones) ───────────
CREATE TABLE IF NOT EXISTS product_events (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  event       text NOT NULL,
  properties  jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_events_event_time_idx ON product_events (event, created_at DESC);
CREATE INDEX IF NOT EXISTS product_events_user_time_idx ON product_events (user_id, created_at DESC);

-- ── 5b. Caché compartida de Google Places (7 días) ────────────
-- La misma búsqueda (nicho + ciudad + idioma) cuesta una sola llamada a Google por semana.
CREATE TABLE IF NOT EXISTS places_cache (
  query_key        text PRIMARY KEY,
  page1            jsonb NOT NULL,
  page2            jsonb,
  next_page_token  text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS places_cache_created_idx ON places_cache (created_at);

-- ── 6. RLS: igual que el resto (la app usa service_role) ──────
ALTER TABLE lead_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE places_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_activity ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'lead_activities' AND policyname = 'block_direct_access_lead_activities') THEN
    CREATE POLICY "block_direct_access_lead_activities" ON lead_activities FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'message_templates' AND policyname = 'block_direct_access_message_templates') THEN
    CREATE POLICY "block_direct_access_message_templates" ON message_templates FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'daily_activity' AND policyname = 'block_direct_access_daily_activity') THEN
    CREATE POLICY "block_direct_access_daily_activity" ON daily_activity FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'places_cache' AND policyname = 'block_direct_access_places_cache') THEN
    CREATE POLICY "block_direct_access_places_cache" ON places_cache FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'product_events' AND policyname = 'block_direct_access_product_events') THEN
    CREATE POLICY "block_direct_access_product_events" ON product_events FOR ALL TO anon, authenticated USING (false) WITH CHECK (false);
  END IF;
END $$;

-- ── 7. Verificación ───────────────────────────────────────────
SELECT pricing_version, plan, count(*) FROM users GROUP BY 1, 2 ORDER BY 1, 2;
SELECT tablename, rowsecurity FROM pg_tables
WHERE schemaname = 'public' AND tablename IN ('lead_activities','message_templates','product_events');


-- ============================================================
-- CONSULTAS DEL EMBUDO (ejecutar cuando haya datos)
-- ============================================================

-- A. Embudo de upgrade Go → Pro, últimos 30 días (usuarios únicos por paso)
WITH e AS (
  SELECT user_id, event, properties, created_at FROM product_events
  WHERE created_at > now() - interval '30 days'
)
SELECT
  count(DISTINCT user_id) FILTER (WHERE event = 'lead_cap_reached')                         AS tope_leads,
  count(DISTINCT user_id) FILTER (WHERE event = 'pro_feature_attempted')                    AS intentan_funcion_pro,
  count(DISTINCT user_id) FILTER (WHERE event = 'upgrade_prompt_viewed')                    AS ven_aviso,
  count(DISTINCT user_id) FILTER (WHERE event = 'upgrade_prompt_clicked')                   AS clic_aviso,
  count(DISTINCT user_id) FILTER (WHERE event = 'checkout_started' AND properties->>'fromPlan' = 'go') AS checkout_desde_go,
  count(DISTINCT user_id) FILTER (WHERE event = 'plan_changed' AND properties->>'from' = 'go')         AS suben_desde_go
FROM e;

-- B. Qué aviso convierte mejor (vistos → clics), por disparador
SELECT properties->>'trigger' AS disparador,
       count(*) FILTER (WHERE event = 'upgrade_prompt_viewed')  AS vistos,
       count(*) FILTER (WHERE event = 'upgrade_prompt_clicked') AS clics,
       round(100.0 * count(*) FILTER (WHERE event = 'upgrade_prompt_clicked')
             / NULLIF(count(*) FILTER (WHERE event = 'upgrade_prompt_viewed'), 0), 1) AS ctr_pct
FROM product_events
WHERE event IN ('upgrade_prompt_viewed','upgrade_prompt_clicked')
  AND created_at > now() - interval '30 days'
GROUP BY 1 ORDER BY clics DESC;

-- C. Embudo de la prueba: registro → checkout → prueba → primer cobro (por semana de registro)
WITH firsts AS (
  SELECT user_id,
         min(created_at) FILTER (WHERE event = 'user_signed_up')   AS signup,
         min(created_at) FILTER (WHERE event = 'checkout_started') AS checkout,
         min(created_at) FILTER (WHERE event = 'trial_started')    AS trial,
         min(created_at) FILTER (WHERE event = 'trial_converted')  AS converted
  FROM product_events GROUP BY user_id
)
SELECT date_trunc('week', signup) AS semana,
       count(*)          AS registros,
       count(checkout)   AS checkout,
       count(trial)      AS pruebas,
       count(converted)  AS pagan,
       round(100.0 * count(converted) / NULLIF(count(trial), 0), 1) AS prueba_a_pago_pct
FROM firsts WHERE signup IS NOT NULL
GROUP BY 1 ORDER BY 1 DESC LIMIT 12;

-- C2. Pruebas canceladas antes de cobrar
SELECT count(*) FILTER (WHERE event = 'trial_started')  AS pruebas,
       count(*) FILTER (WHERE event = 'subscription_cancelled' AND properties->>'previousPlan' IS NOT NULL) AS cancelaciones
FROM product_events WHERE created_at > now() - interval '30 days';

-- D. Uso del CRM (hábito diario): usuarios activos y acciones por día
SELECT date_trunc('day', created_at) AS dia,
       count(DISTINCT user_id) AS usuarios,
       count(*) FILTER (WHERE event = 'activity_logged')       AS actividades,
       count(*) FILTER (WHERE event = 'follow_up_set')         AS seguimientos,
       count(*) FILTER (WHERE event = 'call_session_started')  AS sesiones_llamada
FROM product_events
WHERE event IN ('activity_logged','follow_up_set','call_session_started','lead_saved')
  AND created_at > now() - interval '30 days'
GROUP BY 1 ORDER BY 1 DESC;

-- E. MRR estimado desde la base (cruzar con Stripe → Billing → Analytics)
-- v1 = precios antiguos (9 / 19); v2 mensual 12 / 22 / 32; v2 anual 9 / 19 / 29 al mes.
SELECT plan, pricing_version, billing_interval, count(*) AS clientes,
       count(*) * CASE
         WHEN pricing_version = 'v1' THEN CASE plan WHEN 'go' THEN 9 WHEN 'pro' THEN 19 ELSE 39 END
         WHEN billing_interval = 'annual' THEN CASE plan WHEN 'go' THEN 9 WHEN 'pro' THEN 19 WHEN 'agency' THEN 29 ELSE 0 END
         ELSE CASE plan WHEN 'go' THEN 12 WHEN 'pro' THEN 22 WHEN 'agency' THEN 32 ELSE 0 END
       END AS mrr_usd
FROM users
WHERE plan <> 'free' AND stripe_subscription_id IS NOT NULL
GROUP BY 1, 2, 3 ORDER BY mrr_usd DESC;

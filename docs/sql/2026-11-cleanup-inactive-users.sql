-- ============================================================
-- Huntly · limpieza de usuarios inactivos (BORRADO PERMANENTE)
-- Ejecutar en Supabase → SQL Editor, paso a paso. No se puede deshacer:
-- haz antes un backup (Database → Backups) o exporta la tabla users.
--
-- Se borra a quien cumple TODO esto:
--   · plan gratis y nunca tuvo suscripción ni empezó un pago (sin stripe_customer_id)
--   · ningún lead guardado
--   · sin entrar en 90 días (o nunca entró y se registró hace más de 90 días)
-- Su cuenta de Clerk sigue existiendo: si vuelve, se le crea un usuario nuevo
-- y tiene que empezar la prueba de 7 días.
-- ============================================================

-- ── 1. Vista previa: a quién afecta (no borra nada) ───────────
WITH inactive AS (
  SELECT u.id
  FROM users u
  WHERE u.plan = 'free'
    AND u.stripe_customer_id IS NULL
    AND u.stripe_subscription_id IS NULL
    AND coalesce(u.last_login_at, u.created_at) < now() - interval '90 days'
    AND NOT EXISTS (SELECT 1 FROM saved_leads l WHERE l.user_id = u.id)
)
SELECT
  (SELECT count(*) FROM inactive)                                                     AS usuarios,
  (SELECT count(*) FROM search_history h WHERE h.user_id IN (SELECT id FROM inactive)) AS busquedas,
  (SELECT count(*) FROM users)                                                        AS usuarios_totales;

-- Muestra de 20 para revisar a ojo
SELECT id, email, created_at, last_login_at, searches_count
FROM users u
WHERE u.plan = 'free'
  AND u.stripe_customer_id IS NULL
  AND u.stripe_subscription_id IS NULL
  AND coalesce(u.last_login_at, u.created_at) < now() - interval '90 days'
  AND NOT EXISTS (SELECT 1 FROM saved_leads l WHERE l.user_id = u.id)
ORDER BY created_at
LIMIT 20;

-- ── 2. Borrado (en una transacción) ───────────────────────────
-- Ejecútalo solo cuando el paso 1 te cuadre. Va todo en una transacción:
-- si falla cualquier línea, no se borra nada.
BEGIN;

CREATE TEMP TABLE cleanup_ids ON COMMIT DROP AS
SELECT u.id
FROM users u
WHERE u.plan = 'free'
  AND u.stripe_customer_id IS NULL
  AND u.stripe_subscription_id IS NULL
  AND coalesce(u.last_login_at, u.created_at) < now() - interval '90 days'
  AND NOT EXISTS (SELECT 1 FROM saved_leads l WHERE l.user_id = u.id);

DELETE FROM search_history WHERE user_id IN (SELECT id FROM cleanup_ids);
DELETE FROM referrals WHERE referrer_user_id IN (SELECT id FROM cleanup_ids) OR referred_user_id IN (SELECT id FROM cleanup_ids);
DELETE FROM product_events WHERE user_id IN (SELECT id FROM cleanup_ids);
-- daily_activity, lead_activities y message_templates se borran solos (ON DELETE CASCADE).
-- Quien fue invitado por un usuario borrado conserva su cuenta, sin el enlace al invitador.
UPDATE users SET referred_by = NULL WHERE referred_by IN (SELECT id FROM cleanup_ids);
DELETE FROM users WHERE id IN (SELECT id FROM cleanup_ids);

COMMIT;

SELECT count(*) AS usuarios_restantes FROM users;

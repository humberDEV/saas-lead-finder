# Huntly: traspaso (fases 5 y 6 y siguientes)

Rama: `claude/xenodochial-ardinghelli-288e8b` (worktree en `.claude/worktrees/xenodochial-ardinghelli-288e8b`).
Último commit hecho: `55553de` (fase 4). Nada está en `main`.
Probar en local: `npm run dev` (puerto 3000). `npx tsc --noEmit` y `next build` pasan.

## Lo que ya está hecho (fases 1 a 4)

- **Acceso:** solo con plan de pago o con la prueba de 7 días con tarjeta.
  - `/start` es la única puerta: elegir plan, pagar o empezar la prueba.
  - `app/[locale]/(app)/layout.tsx` redirige a `/start` si `hasAppAccess(user)` es falso.
  - `/api/stripe/confirm` aplica la Checkout Session al volver de Stripe (`lib/billing.ts`, compartido con el webhook).
- **Planes** (`lib/plans.ts`):
  - Go 50 búsquedas, Pro 150 y Agency 250.
  - Precios mensuales 12/22/32 $ y anuales 9/19/29 $ al mes.
  - Variables de los precios nuevos: `STRIPE_PRICE_<PLAN>_<MONTHLY|ANNUAL>`.
  - Condiciones antiguas: `users.pricing_version = 'v1'`.
  - Durante la prueba: 15 búsquedas.
  - Go tiene un tope de 50 leads abiertos.
  - Pro y Agency desbloquean el CRM Pro: seguimientos, historial, valor, plantillas y CSV.
- **Pestañas:** Hoy (`/dashboard`) · Buscar · Guardados (`/crm`) · Clientes (`/pipeline`) · Ajustes.
- **Hoy:** resumen, "Hoy toca", racha, lista "para llamar ahora" y búsquedas recientes.
- **Email diario:**
  - Pro y Agency lo reciben cada mañana; Go, el resumen de los lunes.
  - Envío programado: `/api/cron/morning?band=eu|am`, configurado en `vercel.json`.
  - Darse de baja: `/api/email/unsubscribe`, con enlace firmado.
- **Racha** (`lib/streak.ts`, tabla `daily_activity`): días laborables seguidos con algún contacto. Sábados y domingos no la cortan.
- **Guardados** (`components/crm/SavedView.tsx`): cola de llamadas con las pestañas Hoy toca / Nuevos / Sin respuesta / Descartados y acciones masivas.
- **Clientes** (`components/crm/ClientsView.tsx`):
  - Tablero con `@dnd-kit`: INTERESADO → PROPUESTA → NEGOCIACION → CERRADO, más una zona PERDIDO.
  - Al pasar a Ganado: confeti (`canvas-confetti`) y pregunta del importe.
  - Interruptor para ver la lista de Ganados.
- **Estados:** `PENDIENTE`, `CONTACTADO`, `INTERESADO`, `PROPUESTA`, `NEGOCIACION`, `CERRADO` (ganado), `PERDIDO`, `DESCARTADO`.
  - Constantes en `components/crm/crm-constants.tsx`.
  - Validación en `app/api/leads/route.ts`.
- **Mensajes y guiones** (`lib/messages/`), escritos a mano por nicho (`niches.ts`):
  - País: España (vosotros, "web") y Latinoamérica (ustedes, "página web").
  - Tono: cercano, profesional o directo.
  - Se configura en Ajustes → Tus mensajes.
  - Hook: `hooks/useMessages.ts`.
- **Búsqueda:**
  - 1 página de Google por búsqueda.
  - "Ver 20 más" sin gastar búsqueda (`/api/search/more`).
  - Caché compartida de 7 días (`lib/places.ts`, tabla `places_cache`).
- **Demos eliminadas.** `/demo/*` redirige a la landing.
- **Entrar y crear cuenta:** una sola pantalla con Clerk en español (`/[locale]/sign-in`).

## Pendiente del dueño (no es código)

1. Ejecutar `docs/sql/2026-11-crm-plans.sql` en Supabase. Es idempotente y solo añade cosas; se puede ejecutar ya en producción.
2. **Todavía no:** `docs/sql/2026-11-cleanup-inactive-users.sql`. Borra datos para siempre: solo al publicar y con un backup hecho.
3. En Stripe:
   - crear los 6 precios nuevos y ponerlos en las variables `STRIPE_PRICE_*`;
   - comprobar que `STRIPE_PRO_PRICE_ID` (Agency antiguo) es el que toca;
   - activar Adaptive Pricing;
   - suscribir el webhook a `customer.subscription.trial_will_end`.
4. En Vercel: definir `CRON_SECRET`. Si el volumen pasa de 100 emails al día, hace falta el plan de pago de Resend.

## Convenciones (respetarlas)

- **Diseño:** leer `~/.claude/DESIGN_RULES.md`.
  - Nada de degradados, brillos (glow) ni negrita (solo regular y medium).
  - Texto en formato frase y sin etiquetas en mayúsculas.
  - Tokens semánticos de Tailwind (`bg-surface`, `text-ink`, `bg-accent`…). Están definidos en `app/[locale]/globals.css`, y `.huntly-portal` fija el tema oscuro.
  - Tarjetas con `rounded-[24px]` a `rounded-[32px]`, nunca `rounded-xl/2xl/3xl`, porque `.huntly-app` las fuerza a 0,5rem.
  - Animaciones de menos de 300 ms, respetando `prefers-reduced-motion`.
- **Textos de la interfaz:** en `messages/es.json` y `messages/en.json`.
  - Añadir bloques nuevos al final o con inserción de texto, sin reformatear el archivo entero.
  - ICU: escapar las llaves literales con `'{nombre}'`.
- **Base de datos:** todo pasa por `lib/db.ts` (Supabase, de snake_case a camelCase).
  - Las columnas nuevas se añaden al SQL de `docs/sql/` con `IF NOT EXISTS`.
  - Si una columna puede no existir aún, el código debe degradar sin romperse (ver `savedLead.update` y `create`).
- **Eventos del embudo:** `trackEvent` en `lib/events.ts`. Los eventos que puede mandar el navegador van en la lista blanca `CLIENT_EVENTS`.
- **Variables de entorno heredadas:** no renombrar `STRIPE_GO_PRICE_ID`, `STRIPE_STARTER_PRICE_ID` ni `STRIPE_PRO_PRICE_ID`.
- **No tocar `main`.** Commits en esta rama.

---

## Fase 5: Presupuestos

**Objetivo:** desde un lead, crear un presupuesto bonito, enviarlo como enlace o PDF y que el cliente lo acepte. Incluido en **todos los planes de pago** (también Go).

**Datos (SQL nuevo, añadir a `docs/sql/`):**
- `business_profiles`: los datos del usuario que aparecen en el presupuesto.
  - Campos: `user_id` (PK), `business_name`, `tax_id` (NIF/RFC/NIT), `email`, `phone`, `address`, `logo_url`, `brand_color` (hex), `default_terms`, `default_validity_days` (15), `currency`, `tax_rate` (21 en España, 16 en México…).
- `quotes`:
  - Identificación y relación: `id`, `user_id`, `lead_id`, `number` (correlativo por usuario, por ejemplo "2026-014"), `public_token` (aleatorio, para el enlace).
  - Estado: `status` (`draft` | `sent` | `viewed` | `accepted` | `rejected` | `expired`).
  - Contenido: `title`, `items` (jsonb `[{description, qty, unit_price}]`), `discount`, `tax_rate`, `currency`, `notes`, `valid_until`.
  - Fechas: `sent_at`, `viewed_at`, `accepted_at`, `accepted_name`, `created_at`, `updated_at`.
- RLS de bloqueo como el resto (la app usa service_role).

**Pantallas:**
- Pestaña **Presupuestos** (`/quotes`) en la barra lateral, entre Clientes y Ajustes.
  - Lista con número, cliente, total, estado y fecha.
  - Filtros: Borradores · Enviados · Aceptados.
- **Editor** (`/quotes/[id]`), con vista previa del documento al lado (en móvil, en una pestaña):
  - Líneas que se añaden, borran y reordenan.
  - Subtotal, descuento, IVA y total calculados.
  - Validez, notas y condiciones.
  - Plantillas de conceptos según lo que vende el usuario (`offer_kind`); con "web": diseño, dominio y hosting, mantenimiento mensual, SEO local.
- Desde la ficha del lead (`CrmLeadDetail`) y la tarjeta de Clientes: botón "Crear presupuesto", que rellena el cliente con los datos del lead.
- **Página pública** `/p/[token]`:
  - Sin login y sin noindex roto.
  - Con el logo y el color de marca del usuario (aquí sí: el panel no se personaliza).
  - Botones **Aceptar** (pide el nombre, como firma) y **Rechazar**.
  - Marca `viewed_at` la primera vez que se abre.
- **PDF:** generarlo con `@react-pdf/renderer` en `/api/quotes/[id]/pdf`, o con impresión del navegador y CSS `@media print` en la página pública. Lo más rápido y robusto es lo segundo, con un botón "Descargar PDF".
- **Enviar:**
  - copiar enlace;
  - WhatsApp con un mensaje generado ("Te paso el presupuesto: {link}"), en el tono de `lib/messages`;
  - email con Resend (opcional), con la plantilla en `emails/`.

**Conexión con Clientes:**
- Enviar el presupuesto pasa el lead a `PROPUESTA` y pone `deal_value` igual al total.
- Que el cliente lo acepte pasa el lead a `CERRADO`. El usuario ve confeti la próxima vez que abra Clientes (avisarle en Hoy y por email "¡X ha aceptado tu presupuesto!").
- Rechazar el presupuesto pasa el lead a `NEGOCIACION`, y si se rechaza de nuevo, a `PERDIDO`. No hacerlo automático: preguntar.

**Eventos:** `quote_created`, `quote_sent`, `quote_viewed`, `quote_accepted`, `quote_rejected`.

**Ajustes:** sección "Tu negocio en los presupuestos" (business_profile) con subida de logo (Supabase Storage, bucket público `logos`).

---

## Fase 6: Ranking y perfiles

**Objetivo:** motivación a diario (la racha ya existe) y prueba social.

**Datos:**
- `users`: añadir `public_profile` (bool, false por defecto), `handle` (único, para `/u/[handle]`), `display_mode` (`name` | `anonymous`), `agency_name`, `bio`, `show_amounts` (bool, false).
- Al pasar un lead a Ganado (modal de `ClientsView`), añadir la casilla "Contar esta venta en el ranking". Columna `saved_leads.counts_public` (bool).

**Pantallas:**
- **Ranking** (`/ranking`) con dos clasificaciones:
  - racha actual (calculada a partir de `daily_activity`);
  - ventas cerradas en los últimos 30 días (`CERRADO` con `counts_public`).
- Cada usuario sale con su nombre (o "Anónimo") y su ciudad. **Nunca importes**, salvo que tenga `show_amounts`.
- Tu posición siempre visible ("Eres el 14º en racha"), aunque no estés en el top.
- **Perfil público opcional** `/u/[handle]`: agencia, bio, ventas cerradas, racha y nichos con los que trabaja. Opcionalmente con botón de contacto.
- Ajustes: interruptor "Aparecer en el ranking", nombre o anónimo, `handle` y perfil público.

**Rendimiento:** calcular el ranking con una vista materializada o con un cron diario (`/api/cron/leaderboard`) que guarde una tabla `leaderboard_snapshots`. No recalcular la racha de todos en cada petición.

**Privacidad:** desactivado por defecto. No mostrar nunca los nombres de los negocios cliente, solo cuántos hay.

---

## Siguiente tanda (después de la fase 6)

1. **Alertas de negocios nuevos:**
   - El usuario guarda búsquedas (nicho + ciudad).
   - Un cron semanal las repite y avisa de los negocios sin web que antes no estaban.
   - Cada alerta gasta una búsqueda de la cuota del usuario; si no le quedan, no se ejecuta.
   - Usar `places_cache` y comparar por `place_id`.
   - Límites: Go 1 alerta, Pro 3, Agency 10.
2. **Agency con equipo:** varios usuarios (asientos) y asignar leads a cada uno. "Quién llama y quién cierra" en Clientes. Es lo que justifica Agency, que ahora solo da más búsquedas.
3. **Rediseño de Buscar y Ajustes** con el sistema de diseño nuevo. Siguen con clases hex antiguas (`search/page.tsx` es grande; hacerlo por partes).
4. **Guiones editables:** guardar una copia por usuario que sobrescriba `buildCallScript`.
5. **Buscador ⌘K** (`cmdk`) para ir a cualquier negocio o acción.

## Huecos conocidos y comprobaciones pendientes

- No se ha probado con una sesión real dentro de la app: Hoy, Guardados, Clientes, Ajustes y el modo llamada. Hacerlo con la cuenta del dueño en localhost.
- El modal de pago de la búsqueda (`search/page.tsx`, `PaywallModal`) sigue existiendo, pero ya no hay usuarios gratis dentro de la app. Se puede simplificar o quitar.
- `app/admin/page.tsx` calcula el MRR con `priceMonthly`. No cuadra con los precios antiguos ni con los anuales; la consulta E del SQL sí lo calcula bien.
- El email diario solo se manda en español.
- `hooks/useFlashOffer.ts` y los restos de la oferta flash ya no se usan. Se pueden borrar.
- `components/FeatureUnlockScreen.tsx` tiene un degradado violeta antiguo (aviso de diseño sin resolver).

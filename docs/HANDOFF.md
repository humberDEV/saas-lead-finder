# Estado actualizado · 30 de noviembre de 2026

Este bloque prevalece sobre el estado y los pendientes históricos que aparecen más abajo. El resto de este archivo conserva las especificaciones y el contexto que dejó Claude.

## Rama y estado del trabajo

- Worktree: `.claude/worktrees/xenodochial-ardinghelli-288e8b`. Rama: `claude/xenodochial-ardinghelli-288e8b`. No se ha integrado en `main`.
- Fases 1–4: Claude (`55553de`, handoff `9114a6e`). Fase 5 (Presupuestos): Codex (`2a0a2f1`, arreglo de layouts `13ecc10`).
- **`df6a689` (Claude, 30 nov):** termina y corrige el trabajo que Codex dejó sin commit (navegación, Buscar, Ajustes, Historial y cambio de plan). Ya no queda nada a medias sin commit.
- El usuario pide **no usar Impeccable**. Seguir el estilo de Hoy, Guardados, Clientes y Presupuestos y `~/.claude/DESIGN_RULES.md`.
- Comprobado: `npx tsc --noEmit` limpio y `HUNTLY_NEXT_DIST_DIR=.next-check next build` pasando. En el navegador, sin sesión, solo se pudo ver la redirección a entrar y la página pública de presupuesto no disponible. **Falta probar la app con la cuenta del dueño** (ver lista abajo).

**Planes actuales del código:** Go 50 búsquedas ($12 mensual o $9/mes anual), Pro 150 ($22 o $19), Agency 250 ($32 o $29). La prueba tiene 15 búsquedas. Los clientes `v1` conservan sus condiciones hasta cambiar de plan. No renombrar las variables Stripe heredadas.

## Qué se revisó y cambió el 30 de noviembre

**Navegación (latencia).** Se mantiene lo bueno de Codex: datos del shell desde el layout del servidor, `React.cache` en `getOrCreateUser`, leads (`LeadsProvider`) e historial (`useSearchHistory`) en memoria mientras se navega, `loading.tsx` y enlaces con idioma. Se añadió:
- `i18n/navigation.ts` (`Link`/`useRouter` de next-intl). Hoy, Guardados, Clientes y el aviso de mejora tenían enlaces sin idioma (`/crm`, `/search`…) que pasaban por una redirección del middleware en cada clic. Usar estos `Link`/`useRouter` en código nuevo de la app.
- `experimental.staleTimes` en `next.config.mjs` (dinámico 180 s): volver a una sección ya visitada sale de la caché del router.
- `sectionCache` en `SidebarContext`: la lista de Presupuestos se muestra al instante al volver y se refresca detrás.
- Una búsqueda en curso sigue si sales de Buscar; al volver, la página espera a esa búsqueda y muestra los resultados (`inFlightSearch` en `search/page.tsx`).
- La mejora no se ha medido con sesión real. En `npm run dev` la primera visita a cada sección compila y tarda; medir en producción o con `next start`.

**Buscar, Ajustes, Historial.** Revisado el rediseño de Codex y terminado: sin divisores internos, cajas discontinuas, etiquetas en mayúsculas ("ALEATORIO", "1. Nicho") ni clases antiguas. Esqueleto de carga al buscar. Repetir una búsqueda del historial rellena el formulario y el texto está traducido. Selector de mapa y modal de invitación rehechos con tokens (el mapa conserva su estilo oscuro). Ajustes: secciones Cuenta y plan, Tu negocio, Mensajes, Avisos e Invitaciones; Cuenta y plan muestra el importe real de Stripe (`/api/billing`), renovación, límites y precios actuales mensual/anual.

**Cambio de plan (`/api/stripe/switch-plan`), revisado sin tocar Stripe:**
- Fallo grave corregido: cambiar de plan recargaba todas las búsquedas (bajar y volver a subir daba búsquedas casi gratis). Ahora las usadas siguen usadas (`tokensAfterPlanSwitch` en `lib/plans.ts`), en la ruta, en el webhook (`upgradeUser`) y en `invoice.paid` (las facturas `subscription_update` no recargan).
- Subir de plan o cambiar mensual↔anual se cobra hoy (`always_invoice`) con `payment_behavior: pending_if_incomplete`: si el pago falla, la suscripción no cambia y la app avisa. Bajar de plan deja crédito para la próxima factura. En la prueba no se cobra nada.
- El intervalo actual se lee del precio de Stripe, no de la base (las filas `v1` pueden decir "monthly" por defecto). Un `v1` que no cambia ni plan ni intervalo conserva sus condiciones; cualquier cambio lo pasa a `v2` y la página lo avisa.
- `/pricing` explica cada caso antes de confirmar y el mismo plan con otra modalidad dice "Pasar a anual/mensual" (antes decía "Cambiar a Pro").
- **No probado contra Stripe.** Hay que probarlo en modo test (ver pendientes).

**Fase 5 (Presupuestos), revisión.** El servidor está bien: todas las rutas comprueban dueño y acceso, las transiciones van en funciones SQL con revisión (sin carreras), la página pública solo expone campos del documento y no indexa. No se encontraron fallos; falta el recorrido real con la cuenta del dueño.

## Diseño de la app (30 nov, con el dueño)

- Base común en `components/app/AppPage.tsx` (ancho 1200 px, o 1480 en tableros; título, márgenes y espaciado) y botones en `components/app/buttons.ts` (pastilla; `btn("primary"|"secondary"|"ghost", "lg"|"md"|"sm")`). Usarlos en pantallas nuevas.
- Profundidad: tokens oscuros con más contraste en `.huntly-portal` y una sombra con borde fino para toda tarjeta `bg-surface` dentro de `main` (regla en `globals.css`, utilidad `shadow-panel`).
- Estados vacíos con boceto de la sección: `components/app/EmptyState.tsx`.
- Transición de entrada por sección: `app/[locale]/(app)/template.tsx`.
- Buscar: barra única con halo animado (`.huntly-halo`) y título con palabra que rota. **Excepción a "sin brillos" pedida por el dueño** para los vídeos promocionales; el dueño pidió que fuese sutil.
- Hoy: cifras de la semana más grandes y cambio frente a la semana anterior (`/api/crm/summary` devuelve también la semana previa).

## Equipo en Agency (30 nov)

- Decidido con el dueño: 3 personas (dueño + 2), invitación por enlace, cartera común con filtro «Míos», 250 búsquedas compartidas.
- **SQL pendiente del dueño:** `docs/sql/2026-12-teams.sql` (tablas `teams`, `team_members` y columna `saved_leads.assigned_to`). Es aditivo e idempotente. Sin él, la app funciona como antes y Ajustes → Equipo muestra un aviso.
- `lib/team.ts` → `getAccount(clerkId)` devuelve `actor` (quien entra: sus preferencias, racha y firma) y `account` (cuyos datos y plan se usan: el dueño, para un compañero). Las rutas de datos (leads, búsqueda, historial, presupuestos, plantillas, resumen) usan `account`. Facturación (checkout, portal, cambio de plan, `/api/billing`) devuelve 403 `team_member` a los compañeros.
- Pantallas: Ajustes → Equipo (`TeamSettings`), `/[locale]/join/[token]`, «Se encarga» en la ficha del negocio, filtro «Míos» en Guardados e inicial del responsable en Guardados y Clientes. Quien guarda un negocio queda como responsable.
- Si el dueño deja Agency, los compañeros vuelven a su propia cuenta (sin plan → `/start`). Quitar a alguien deja sus negocios sin responsable.
- **No probado de punta a punta:** necesita el SQL y una cuenta Agency de prueba más una segunda cuenta. Los compañeros no reciben el email de la mañana (se envía según su propio plan); pendiente decidir.

## Next.js 15 y Huntly desde Claude/ChatGPT (30 nov)

- **Actualizado a Next.js 15.5, React 19 y Clerk 7** (`40262b6`): APIs asíncronas (`params`, `headers()`), `<Show when>` en lugar de `SignedIn/SignedOut`, `auth.protect()`, variables de apariencia de Clerk nuevas. `/favicon.ico` reescrito a `/icon.png`.
- **Servidor MCP en `/mcp`** con `@clerk/mcp-tools` + `mcp-handler`: `app/mcp/route.ts`, `lib/mcp.ts`, `lib/mcp-tools.ts` y metadatos en `app/.well-known/`. Herramientas: `search_businesses`, `save_businesses`, `who_to_call_today`, `update_lead_status`, `prepare_whatsapp`. Usan `getAccount` (equipo Agency incluido) y la misma búsqueda que la app (`lib/search-run.ts`, ahora compartida con `/api/search`).
- El middleware deja pasar `/mcp` y `/.well-known/*` sin locale ni sesión. Sin token responde 401 con `WWW-Authenticate` (comprobado en local).
- **Configuración del dueño:** en Clerk (Agents → MCP servers) añadir `http://localhost:3000/mcp` en Development y `https://tryhuntly.com/mcp` en Production, con «Allow public clients». En Vercel, `MCP_RESOURCE_URL=https://tryhuntly.com/mcp` (si no, se usa `NEXT_PUBLIC_APP_URL` + `/mcp`).
- ChatGPT solo permite conectores con escritura en Business/Enterprise; la portada y Ajustes → Claude y ChatGPT ya lo dicen.
- **No probado con un asistente real todavía** (necesita el login OAuth del dueño).

## Qué debe probar el dueño en localhost (con su cuenta, sin crear datos reales)

1. Entrar y moverse entre Hoy, Buscar, Guardados, Clientes, Presupuestos y Ajustes varias veces: ¿sigue notándose espera?
2. Buscar: volver a una búsqueda sin perder resultados; salir mientras busca y volver. **Cada búsqueda gasta cuota real y llama a Google.** Mejor repetir una del historial (no gasta).
3. Ajustes en escritorio y móvil: importe y renovación correctos, precios, cambio de sección.
4. `/pricing`: ver los textos al pulsar un cambio. **No confirmar el cambio** con la cuenta real.

## Pendientes

- Probar el cambio de plan en **modo test de Stripe** con una suscripción de prueba: subir, bajar, mensual→anual, anual→mensual, tarjeta que falla (`4000 0000 0000 0341`) y un cliente `v1`.
- El aviso de React por decimales en `NoteGauge` de la landing (hidratación) sigue; es de la landing, no de la app.
- Fase 6, MRR del admin, digest solo en español, restos de oferta flash y `FeatureUnlockScreen`: igual que abajo.

## Producción y localhost

- El `.env.local` apunta al proyecto Supabase `leadfinder`, rama `main · Production`, URL `vzatfojmychgxsqdchya.supabase.co`. **Es la base de producción que el usuario mostró**, no una base de prueba. No crear leads, presupuestos, pruebas de pago ni mandar emails reales allí para validar.
- El usuario ejecutó en Supabase tanto `2026-11-crm-plans.sql` como `2026-11-quotes.sql`. Se comprobó en lectura que existen las columnas CRM/planes, tablas de Presupuestos y el bucket público `logos`.
- **No ejecutar `2026-11-cleanup-inactive-users.sql` todavía.** Borra usuarios/datos permanentemente; el handoff de Claude dice hacerlo solo al publicar, después de revisar la vista previa y tener backup. El panel mostrado indicaba que no había backups.
- Había un servidor en `localhost:3000` apuntando a este worktree. Se reinició y la ruta `/es/quotes` respondió con el flujo de autenticación. Un `fetch` sin cabeceras de navegación puede recibir 404 de Clerk para rutas protegidas, por lo que no basta para concluir que la página falta.
- Las pruebas seguras anteriores usaron una copia temporal en `/tmp/huntly-quotes-qa`, PGlite y servicios simulados. Es temporal y puede no seguir disponible.

## Pendientes externos y posteriores

- Stripe: crear/configurar los seis precios `STRIPE_PRICE_<PLAN>_<MONTHLY|ANNUAL>`, comprobar `STRIPE_PRO_PRICE_ID` heredado, Adaptive Pricing y webhook `customer.subscription.trial_will_end`. Estado actual en Stripe/Vercel **no verificado**.
- Vercel: comprobar `CRON_SECRET` y configuración de Resend. El usuario debe revisar antes de publicar.
- Fase 6 (ranking y perfiles) sigue pendiente y requiere revisión del usuario antes de empezarla. También quedan las mejoras posteriores descritas abajo.
- Otros huecos que Claude anotó: MRR del admin usa precio mensual genérico y no refleja bien legacy/anuales; digest solo en español; restos de oferta flash; revisar componentes antiguos y pruebas con sesión real.

---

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

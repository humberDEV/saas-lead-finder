import { Resend } from "resend";
import { render } from "@react-email/components";
import { PaymentFailedEmail } from "@/emails/PaymentFailedEmail";
import { PaymentReceiptEmail } from "@/emails/PaymentReceiptEmail";
import { MorningDigestEmail } from "@/emails/MorningDigestEmail";
import { QuoteAcceptedEmail } from "@/emails/QuoteAcceptedEmail";
import type { Quote } from "@/lib/quotes/model";

const FROM = process.env.EMAIL_FROM ?? "Huntly <hola@huntly.app>";
/** Logs delivery errors but never throws into a request/webhook handler. */
async function send(
  to: string,
  subject: string,
  html: string,
  idempotencyKey?: string
) {
  try {
    if (!process.env.RESEND_API_KEY) return false;
    const resend = new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send(
      { from: FROM, to, subject, html },
      idempotencyKey ? { idempotencyKey } : undefined
    );
    if (error) {
      console.error("[email] Failed to send to", to, error);
      return false;
    }
    return true;
  } catch (err) {
    console.error("[email] Failed to send to", to, err);
    return false;
  }
}

export async function sendQuoteAcceptedEmail(to: string, quote: Quote, locale: "es" | "en") {
  const name = quote.customer.name.replace(/[\r\n]+/g, " ").trim();
  const title = locale === "es" ? `¡${name} ha aceptado tu presupuesto!` : `${name} accepted your quote!`;
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://tryhuntly.com";
  const href = new URL(`/${locale}/quotes/${quote.id}`, base).toString();
  const html = await render(QuoteAcceptedEmail({ title, label: `${quote.number} · ${quote.title}`, href, locale }));
  return send(to, title, html, `quote-accepted/${quote.id}`);
}

export async function sendPaymentFailedEmail(
  to: string,
  details: {
    name?: string | null;
    paymentUrl: string;
    amount: string;
    attemptCount: number;
    invoiceId: string;
  }
) {
  if (!to) return false;
  const html = await render(PaymentFailedEmail(details));
  return send(
    to,
    `Acción necesaria: pago pendiente de ${details.amount}`,
    html,
    `payment-failed/${details.invoiceId}/${details.attemptCount}`
  );
}

export async function sendPaymentReceiptEmail(
  to: string,
  details: {
    name?: string | null;
    amount: string;
    invoiceUrl: string;
    invoicePdfUrl?: string | null;
    invoiceId: string;
  }
) {
  if (!to) return false;
  const html = await render(PaymentReceiptEmail(details));
  return send(
    to,
    `Pago recibido: ${details.amount} — factura de Huntly`,
    html,
    `payment-receipt/${details.invoiceId}`
  );
}

/** Optional internal alert; never includes card details or customer PII. */
export async function sendAdminRiskAlertEmail(
  kind: "dispute" | "early_fraud_warning",
  stripeEventId: string,
  referenceId: string,
  live: boolean
) {
  const to = process.env.DISPUTE_ALERT_EMAIL;
  if (!to) return false;

  const isDispute = kind === "dispute";
  const title = isDispute ? "Nueva disputa en Stripe" : "Alerta temprana de fraude en Stripe";
  const href = isDispute
    ? `https://dashboard.stripe.com/${live ? "" : "test/"}disputes/${encodeURIComponent(referenceId)}`
    : `https://dashboard.stripe.com/${live ? "" : "test/"}`;
  const html = `<p>${title}. Revisa el caso y su fecha límite en Stripe.</p><p>Referencia: ${referenceId}</p><p><a href="${href}">Abrir Stripe</a></p>`;
  return send(to, `${title} — Huntly`, html, `risk-alert/${stripeEventId}`);
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
}

/** Plain reminder 3 days before a trial turns into a charge. */
export async function sendTrialEndingEmail(
  to: string,
  details: { name?: string | null; amount: string; date: string; plan: string; subscriptionId: string; manageUrl: string }
) {
  if (!to) return false;
  const hello = details.name ? `Hola, ${escapeHtml(details.name.split(" ")[0])}:` : "Hola:";
  const plan = details.plan.charAt(0).toUpperCase() + details.plan.slice(1);
  const html = `<div style="font-family:system-ui,-apple-system,sans-serif;font-size:15px;line-height:1.6;color:#161321;max-width:520px">
<p>${hello}</p>
<p>Tu prueba gratis de Huntly ${escapeHtml(plan)} termina el <strong style="font-weight:500">${escapeHtml(details.date)}</strong>. Ese día se cobrará <strong style="font-weight:500">${escapeHtml(details.amount)}</strong> y seguirás con todo lo que has guardado.</p>
<p>Si no quieres continuar, cancela antes desde <a href="${escapeHtml(details.manageUrl)}" style="color:#5b36e6">Ajustes</a> y no se te cobrará nada.</p>
<p>Gracias por probar Huntly.</p>
</div>`;
  return send(to, `Tu prueba de Huntly termina el ${details.date}`, html, `trial-ending/${details.subscriptionId}`);
}

export async function sendMorningDigestEmail(
  to: string,
  props: Parameters<typeof MorningDigestEmail>[0],
  idempotencyKey: string
) {
  if (!to) return false;
  const html = await render(MorningDigestEmail(props));
  const subject = props.kind === "daily"
    ? props.dueCount > 0
      ? `Hoy toca: ${props.dueCount} ${props.dueCount === 1 ? "llamada pendiente" : "llamadas pendientes"}`
      : `${props.freshCount} ${props.freshCount === 1 ? "negocio espera" : "negocios esperan"} tu llamada`
    : "Tu semana en Huntly";
  return send(to, subject, html, idempotencyKey);
}

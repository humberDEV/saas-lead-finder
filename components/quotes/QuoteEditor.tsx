"use client";

import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpRight, Copy, MessageCircle, Plus, Printer, Trash2 } from "lucide-react";
import { cloneElement, useEffect, useId, useRef, useState, type ReactElement } from "react";
import { useLocale, useTranslations } from "next-intl";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { formatQuoteMoney, quoteDate, quoteLineAmount, quoteTotals, type BusinessProfile, type Quote, type QuoteItem } from "@/lib/quotes/model";
import { buildQuoteWhatsApp, type Offer, type Tone } from "@/lib/messages/library";
import { QuoteDocument } from "./QuoteDocument";
import { quoteHeading, quoteInput, quoteLink, quotePrimary, quoteRequest, quoteSecondary } from "./quote-ui";

const iconButton = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-surface-raised hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-40";

type Data = { quote: Quote; offer: Offer; tone: Tone };
type Action = "save" | "send" | "revise" | "negotiate" | "lost" | "keep";
type Line = QuoteItem & { key: number };

function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const id = useId();
  return <div className="min-w-0 space-y-1 text-sm text-ink-muted">
    <label className="block" htmlFor={id}>{label}</label>
    {cloneElement(children, { id })}
  </div>;
}

export function QuoteEditor({ id }: { id: string }) {
  const t = useTranslations("quotes");
  const locale = useLocale();
  const [data, setData] = useState<Data | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState<Action | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [confirmRevision, setConfirmRevision] = useState(false);
  const [publicLink, setPublicLink] = useState("");
  const [showLink, setShowLink] = useState(false);
  const lineKey = useRef(0);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const quote = data?.quote;
  const needsBusiness = quote?.status === "draft" && !quote.business.businessName;

  useEffect(() => {
    const controller = new AbortController();
    quoteRequest<Data>(`/api/quotes/${id}`, { signal: controller.signal }).then((next) => {
      setData(next);
      setLines(next.quote.items.map((item) => ({ ...item, key: lineKey.current++ })));
    }).catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [id, retry]);

  useEffect(() => {
    if (!needsBusiness) return;
    const controller = new AbortController();
    const refresh = () => {
      quoteRequest<{ profile: BusinessProfile }>("/api/business-profile", { signal: controller.signal }).then(({ profile }) => {
        if (!profile.businessName) return;
        setData((current) => current?.quote.status === "draft" ? { ...current, quote: { ...current.quote, business: profile } } : current);
        setError((current) => current === "missingBusiness" ? "" : current);
      }).catch(() => {});
    };
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      controller.abort();
    };
  }, [needsBusiness]);

  const canShare = quote?.status === "sent" || quote?.status === "viewed" || quote?.status === "accepted";
  const token = quote?.publicToken;
  useEffect(() => {
    setPublicLink(canShare && token ? new URL(`/${locale}/p/${token}`, window.location.origin).href : "");
  }, [locale, canShare, token]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  function update(patch: Partial<Quote>) {
    setDirty(true);
    setNotice("");
    setError("");
    setData((current) => current && { ...current, quote: { ...current.quote, ...patch } });
  }

  function updateLines(next: Line[]) {
    setLines(next);
    update({});
  }

  function addLine(description = "") {
    if (lines.length < 100) updateLines([...lines, { key: lineKey.current++, description, qty: 1, unit_price: 0 }]);
  }

  function moveLine(index: number, direction: number) {
    const next = [...lines];
    const line = next.splice(index, 1)[0];
    next.splice(index + direction, 0, line);
    updateLines(next);
    setNotice(t("moved", { position: index + direction + 1 }));
  }

  async function act(action: Action) {
    if (!quote || busy) return;
    if (action === "send" && !quote.business.businessName) {
      setError("missingBusiness");
      return;
    }
    if (action === "send" && (!lines.length || quote.validUntil < quoteDate(new Date(), quote.validTimezone))) {
      setError(!lines.length ? "missingItems" : "date");
      return;
    }
    if ((action === "save" || action === "send") && quote.discount > quoteTotals({ ...quote, items: lines }).subtotal) {
      setError("discount");
      return;
    }
    setBusy(action);
    setError("");
    setNotice("");
    try {
      const { title, customer, discount, taxRate, currency, notes, terms, validUntil } = quote;
      const content = action === "save" || action === "send" ? {
        title, customer, discount, taxRate, currency, notes, terms, validUntil,
        items: lines.map(({ description, qty, unit_price }) => ({ description, qty, unit_price })),
      } : undefined;
      const next = await quoteRequest<{ quote: Quote }>(`/api/quotes/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: quote.revision, action, content }),
      });
      setData((current) => current && { ...current, quote: next.quote });
      setLines(next.quote.items.map((item, index) => ({ ...item, key: lines[index]?.key ?? lineKey.current++ })));
      if (["send", "negotiate", "lost"].includes(action)) window.dispatchEvent(new Event("huntly:leads"));
      setDirty(false);
      setConfirmRevision(false);
      setNotice(t(`feedback.${action}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "failed");
    } finally {
      setBusy(null);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(publicLink);
      setNotice(t("copied"));
    } catch {
      setShowLink(true);
      setNotice(t("copyManually"));
    }
  }

  const errors = ["unavailable", "not_found", "conflict", "locked", "invalid", "missingBusiness", "missingItems", "date", "discount", "lead_cap"];
  const errorText = error ? t(`errors.${errors.includes(error) ? error : "failed"}`) : "";
  const back = <Link href={`/${locale}/quotes`} className={`${quoteLink} inline-flex min-h-11 items-center gap-2 text-sm`}><ArrowLeft size={16} aria-hidden />{t("title")}</Link>;
  if (!quote || !data) return (
    <main className="p-5 sm:p-8">
      {back}
      {errorText ? <>
        <p role="alert" className="my-3 text-ink-muted">{errorText}</p>
        <button type="button" className={quoteSecondary} onClick={() => { setError(""); setRetry((n) => n + 1); }}>{t("retry")}</button>
      </> : <p role="status" className="mt-3 text-ink-muted">{t("loading")}</p>}
    </main>
  );

  const draft = quote.status === "draft";
  const rejection = quote.status === "rejected" && quote.leadId && !quote.rejectionResolvedAt;
  const phone = quote.customer.phone.replace(/^00/, "+").replace(/\D/g, "");
  const wa = phone.length >= 7 && phone.length <= 15 && publicLink && quote.status !== "accepted"
    ? `https://wa.me/${phone}?text=${encodeURIComponent(buildQuoteWhatsApp(publicLink, data.tone, locale === "es" ? "es" : "en"))}` : "";
  const current = { ...quote, items: lines };
  const totals = quoteTotals(current);

  return (
    <div className="h-full overflow-y-auto">
      <main className="mx-auto w-full max-w-[1480px] px-4 pb-24 pt-6 sm:px-6 lg:px-10 lg:pt-8">
        {back}
        <header className="mb-6 mt-2 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className={quoteHeading}>{t("document.number", { number: quote.number })}</h1>
            <p className="mt-1 break-words text-sm text-ink-muted">{quote.customer.name} · {t(`status.${quote.status}`)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(!draft || !dirty) && <a href={`/${locale}/quote-print/${quote.id}`} target="_blank" rel="noopener noreferrer" className={quoteSecondary}><Printer size={16} aria-hidden />{t("print")}</a>}
            {publicLink && <button type="button" onClick={copyLink} className={quotePrimary}><Copy size={16} aria-hidden />{t("copy")}</button>}
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={quoteSecondary}><MessageCircle size={16} aria-hidden />WhatsApp</a>}
          </div>
        </header>
        {notice && <p className="mb-3 text-sm text-success" role="status">{notice}</p>}
        {showLink && publicLink && <div className="mb-4"><Field label={t("link")}><input className={quoteInput} value={publicLink} readOnly onFocus={(event) => event.target.select()} /></Field></div>}
        {errorText && <p ref={errorRef} tabIndex={-1} className="mb-4 text-sm text-danger" role="alert">{errorText}</p>}
        {error === "conflict" && <button type="button" className={`${quoteSecondary} mb-4`} onClick={() => window.location.reload()}>{t("reload")}</button>}

        {draft ? (
          <>
            <fieldset className="mb-4 flex gap-2 xl:hidden">
              <legend className="sr-only">{t("view")}</legend>
              {[false, true].map((show) => <label key={String(show)} className="relative cursor-pointer">
                <input name="quote-view" type="radio" className="peer sr-only" checked={preview === show} onChange={() => setPreview(show)} />
                <span className="inline-flex min-h-11 items-center rounded-[12px] px-4 text-sm text-ink-muted peer-checked:bg-surface-raised peer-checked:text-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">{t(show ? "preview" : "edit")}</span>
              </label>)}
            </fieldset>
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <form method="post" className={`${preview ? "hidden xl:block" : ""} space-y-7 rounded-[28px] bg-surface p-4 sm:p-6`}
                onSubmit={(event) => {
                  event.preventDefault();
                  const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
                  void act(submitter?.value === "send" ? "send" : "save");
                }}>
                <fieldset disabled={busy !== null} className="min-w-0 space-y-7">
                  <legend className="sr-only">{t("edit")}</legend>
                  <Field label={t("document.title")}><input name="title" className={quoteInput} required maxLength={200} value={quote.title} onChange={(e) => update({ title: e.target.value })} /></Field>
                  <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2">
                    <legend className="mb-2 font-medium text-ink">{t("customer.title")}</legend>
                    {(["name", "taxId", "email", "phone"] as const).map((key) => (
                      <Field key={key} label={t(`customer.${key}`)}><input name={`customer-${key}`} className={quoteInput} required={key === "name"} type={key === "email" ? "email" : key === "phone" ? "tel" : "text"} maxLength={{ name: 200, taxId: 80, email: 254, phone: 50 }[key]} value={quote.customer[key]} onChange={(e) => update({ customer: { ...quote.customer, [key]: e.target.value } })} /></Field>
                    ))}
                    <div className="sm:col-span-2"><Field label={t("customer.address")}><textarea name="customer-address" className={quoteInput} rows={2} maxLength={500} value={quote.customer.address} onChange={(e) => update({ customer: { ...quote.customer, address: e.target.value } })} /></Field></div>
                  </fieldset>
                  <fieldset className="min-w-0 space-y-3">
                    <legend className="mb-2 font-medium text-ink">{t("items")}</legend>
                    {data.offer.kind === "web" ? (
                      <div className="flex flex-wrap gap-2">
                        {(["design", "hosting", "maintenance", "seo"] as const).map((key) => (
                          <button key={key} type="button" disabled={lines.length >= 100} className="min-h-11 rounded-[12px] bg-surface-raised px-3 text-sm text-ink-muted hover:bg-line hover:text-ink" onClick={() => addLine(t(`templates.${key}`))}>+ {t(`templates.${key}`)}</button>
                        ))}
                      </div>
                    ) : data.offer.text && <button type="button" className={quoteSecondary} disabled={lines.length >= 100} onClick={() => addLine(data.offer.text ?? "")}><Plus size={16} aria-hidden />{data.offer.text}</button>}
                    {lines.map((line, index) => {
                      const editLine = (patch: Partial<QuoteItem>) => updateLines(lines.map((item) => item.key === line.key ? { ...item, ...patch } : item));
                      return (
                        <fieldset key={line.key} className="min-w-0 border-b border-line pb-3">
                          <legend className="sr-only">{t("item", { position: index + 1 })}</legend>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="col-span-2"><Field label={t("description")}><textarea name={`description-${line.key}`} className={quoteInput} rows={2} required maxLength={2000} value={line.description} onChange={(e) => editLine({ description: e.target.value })} /></Field></div>
                            <Field label={t("quantity")}><input name={`quantity-${line.key}`} className={quoteInput} type="number" min="0.01" max="100000" step="0.01" required value={line.qty || ""} onChange={(e) => editLine({ qty: Number(e.target.value) })} /></Field>
                            <Field label={t("unitPrice")}><input name={`price-${line.key}`} className={quoteInput} type="number" min="0" max="1000000" step="0.01" required value={line.unit_price} onChange={(e) => editLine({ unit_price: Number(e.target.value) })} /></Field>
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-sm tabular-nums text-ink-muted">{formatQuoteMoney(quoteLineAmount(line), quote.currency, locale)}</span>
                            <div className="flex gap-1">
                              <button type="button" className={iconButton} disabled={index === 0} aria-label={t("moveUp", { position: index + 1 })} onClick={() => moveLine(index, -1)}><ArrowUp size={16} aria-hidden /></button>
                              <button type="button" className={iconButton} disabled={index === lines.length - 1} aria-label={t("moveDown", { position: index + 1 })} onClick={() => moveLine(index, 1)}><ArrowDown size={16} aria-hidden /></button>
                              <button type="button" className={`${iconButton} hover:text-danger`} aria-label={t("remove", { position: index + 1 })} onClick={() => updateLines(lines.filter((item) => item.key !== line.key))}><Trash2 size={16} aria-hidden /></button>
                            </div>
                          </div>
                        </fieldset>
                      );
                    })}
                    <button type="button" disabled={lines.length >= 100} onClick={() => addLine()} className={quoteSecondary}><Plus size={16} aria-hidden />{t("addItem")}</button>
                  </fieldset>
                  <fieldset className="grid min-w-0 grid-cols-2 gap-3">
                    <legend className="mb-2 font-medium text-ink">{t("billing")}</legend>
                    <Field label={t("currency")}><select name="currency" className={quoteInput} value={quote.currency} onChange={(e) => update({ currency: e.target.value })}>
                      {SUPPORTED_CURRENCIES.map((code) => <option key={code}>{code}</option>)}
                    </select></Field>
                    <Field label={t("discount")}><input name="discount" className={quoteInput} type="number" min="0" max="100000000" step="0.01" value={quote.discount} onChange={(e) => update({ discount: Number(e.target.value) })} /></Field>
                    <Field label={t("taxRate")}><input name="tax-rate" className={quoteInput} type="number" min="0" max="100" step="0.01" value={quote.taxRate} onChange={(e) => update({ taxRate: Number(e.target.value) })} /></Field>
                    <div className="col-span-2 sm:col-span-1"><Field label={t("validUntil")}><input name="valid-until" className={quoteInput} type="date" required value={quote.validUntil} onChange={(e) => update({ validUntil: e.target.value })} /></Field></div>
                  </fieldset>
                  <div className="space-y-3">
                    <Field label={t("notes")}><textarea name="notes" className={quoteInput} rows={3} maxLength={10000} value={quote.notes} onChange={(e) => update({ notes: e.target.value })} /></Field>
                    <Field label={t("terms")}><textarea name="terms" className={quoteInput} rows={3} maxLength={10000} value={quote.terms} onChange={(e) => update({ terms: e.target.value })} /></Field>
                  </div>
                  {needsBusiness && <p className="text-sm text-ink-muted"><a className={quoteLink} href={`/${locale}/settings#business-profile`} target="_blank" rel="noopener noreferrer">{t("configureBusiness")}</a> {t("configureHint")}</p>}
                  <dl className="flex items-baseline justify-between gap-3 border-t border-line pt-4">
                    <dt className="text-sm text-ink-muted">{t("total")}</dt>
                    <dd className="font-display text-xl font-medium tabular-nums text-ink">{formatQuoteMoney(totals.total, quote.currency, locale)}</dd>
                  </dl>
                  <p className="text-sm text-ink-muted">{t("prepareHint")}</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" value="save" className={quoteSecondary} disabled={busy !== null}>{t(busy === "save" ? "saving" : "save")}</button>
                    <button type="submit" value="send" className={quotePrimary} disabled={busy !== null}>{t(busy === "send" ? "preparing" : "prepare")}</button>
                  </div>
                </fieldset>
              </form>
              <div className={`xl:sticky xl:top-5 ${preview ? "" : "hidden xl:block"}`}>
                <QuoteDocument quote={current} branded />
              </div>
            </div>
          </>
        ) : (
          <div className="max-w-4xl space-y-4">
            {rejection && (
              <section className="space-y-3 rounded-[24px] bg-surface p-5">
                <p className="text-sm text-ink">{t(quote.rejectionCount >= 2 ? "rejection.again" : "rejection.first")}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={quotePrimary} disabled={busy !== null} onClick={() => act("negotiate")}>{t("rejection.negotiate")}</button>
                  {quote.rejectionCount >= 2 && <button type="button" className={quoteSecondary} disabled={busy !== null} onClick={() => act("lost")}>{t("rejection.lost")}</button>}
                  <button type="button" className={quoteSecondary} disabled={busy !== null} onClick={() => act("keep")}>{t("rejection.keep")}</button>
                </div>
              </section>
            )}
            <QuoteDocument quote={current} branded />
            <div className="flex flex-wrap gap-2">
              {publicLink && <a href={publicLink} target="_blank" rel="noopener noreferrer" className={quoteSecondary}>{t("openPublic")} <ArrowUpRight size={16} aria-hidden /></a>}
              {quote.status !== "accepted" && !rejection && !confirmRevision && <button type="button" className={quoteSecondary} onClick={() => setConfirmRevision(true)}>{t("revise")}</button>}
            </div>
            {confirmRevision && <section className="space-y-3 rounded-[24px] bg-surface p-5">
              <p className="text-sm text-ink">{t("reviseHint")}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={quotePrimary} disabled={busy !== null} onClick={() => act("revise")}>{t("revise")}</button>
                <button type="button" className={quoteSecondary} disabled={busy !== null} onClick={() => setConfirmRevision(false)}>{t("cancel")}</button>
              </div>
            </section>}
          </div>
        )}
      </main>
    </div>
  );
}

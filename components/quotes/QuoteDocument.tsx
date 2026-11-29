import type { CSSProperties } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatQuoteMoney, quoteLineAmount, quoteTotals, type Quote } from "@/lib/quotes/model";
import styles from "./QuoteDocument.module.css";

type DocumentData = Pick<Quote, "title" | "number" | "business" | "customer" | "items" | "discount" | "taxRate" | "currency" | "validUntil" | "sentAt" | "createdAt" | "notes" | "terms" | "acceptedName" | "acceptedAt">;

export function QuoteDocument({ quote, branded = false, heading = "h2" }: { quote: DocumentData; branded?: boolean; heading?: "h1" | "h2" }) {
  const t = useTranslations("quotes");
  const locale = useLocale();
  const totals = quoteTotals(quote);
  const money = (value: number) => formatQuoteMoney(value, quote.currency, locale);
  const date = (value: string) => {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value + "T00:00:00Z" : value;
    if (!Number.isFinite(Date.parse(day))) return "–";
    return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(day));
  };
  const style = branded && /^#[a-f0-9]{6}$/i.test(quote.business.brandColor)
    ? { "--quote-brand": quote.business.brandColor } as CSSProperties : undefined;
  const Heading = heading;

  return (
    <article className={`${styles.paper} rounded-[28px] p-5 sm:p-8`} style={style}>
      <header className={`${styles.rule} ${styles.keep} space-y-5 pt-5`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 text-sm">
            {quote.business.logoUrl && <img src={quote.business.logoUrl} alt="" referrerPolicy="no-referrer" className="mb-3 h-14 max-w-[9rem] object-contain object-left" />}
            <div className="font-medium">{quote.business.businessName || t("business.title")}</div>
            {[quote.business.taxId, quote.business.address, quote.business.email, quote.business.phone].filter(Boolean).map((field, i) => (
              <p className={`${styles.muted} whitespace-pre-wrap leading-relaxed`} key={i}>{field}</p>
            ))}
          </div>
          <div className={`${styles.muted} text-sm tabular-nums`}>
            <p>{t("document.number", { number: quote.number })}</p>
            <p>{date(quote.sentAt ?? quote.createdAt)}</p>
          </div>
        </div>
        <Heading className="font-display text-[clamp(1.5rem,5cqi,2.5rem)] font-medium leading-tight tracking-[-0.025em]">{quote.title || t("title")}</Heading>
        <div className="flex flex-wrap items-start gap-x-10 gap-y-4 text-sm">
          <div className="min-w-0 flex-1">
            <p className={styles.muted}>{t("document.for")}</p>
            <p className="font-medium">{quote.customer.name}</p>
            {[quote.customer.taxId, quote.customer.address, quote.customer.email, quote.customer.phone].filter(Boolean).map((field, i) => (
              <p className={`${styles.muted} whitespace-pre-wrap`} key={i}>{field}</p>
            ))}
          </div>
          <div>
            <p className={styles.muted}>{t("validUntil")}</p>
            <p>{date(quote.validUntil)}</p>
          </div>
        </div>
      </header>

      <table className="mt-7 w-full table-fixed text-sm" role="table">
        <caption className="sr-only">{t("items")}</caption>
        <thead className={`${styles.itemHead} ${styles.muted} border-b`} role="rowgroup">
          <tr role="row">
            <th scope="col" className="w-[36%] pb-2 pr-2 text-left font-medium">{t("description")}</th>
            <th scope="col" className="w-[16%] pb-2 text-right font-medium">{t("quantity")}</th>
            <th scope="col" className="w-[24%] pb-2 pl-2 text-right font-medium">{t("unitPrice")}</th>
            <th scope="col" className="w-[24%] pb-2 pl-2 text-right font-medium">{t("total")}</th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {quote.items.map((item, i) => (
            <tr className={`${styles.itemRow} ${styles.line} border-b`} key={i} role="row">
              <th scope="row" className="whitespace-pre-wrap py-3 pr-2 text-left align-top font-normal">{item.description || "–"}</th>
              {[
                [t("quantity"), new Intl.NumberFormat(locale).format(item.qty)],
                [t("unitPrice"), money(item.unit_price)],
                [t("total"), money(quoteLineAmount(item))],
              ].map(([label, value]) => (
                <td key={label} className={`${styles.amount} py-3 pl-1 text-right align-top`} role="cell">
                  <span className={`${styles.cellLabel} ${styles.muted} hidden text-xs`} aria-hidden="true">{label}</span>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <dl className={`${styles.keep} ml-auto mt-5 max-w-64 space-y-2 text-sm`}>
        <div className="flex justify-between gap-3"><dt className={styles.muted}>{t("subtotal")}</dt><dd className={styles.amount}>{money(totals.subtotal)}</dd></div>
        {totals.discount > 0 && <div className="flex justify-between gap-3"><dt className={styles.muted}>{t("discount")}</dt><dd className={styles.amount}>{money(-totals.discount)}</dd></div>}
        <div className="flex justify-between gap-3"><dt className={styles.muted}>{t("tax")} ({quote.taxRate} %)</dt><dd className={styles.amount}>{money(totals.tax)}</dd></div>
        <div className={`${styles.line} flex justify-between gap-3 border-t pt-3 text-lg font-medium`}><dt>{t("total")}</dt><dd className={styles.amount}>{money(totals.total)}</dd></div>
      </dl>
      {(quote.notes || quote.terms || quote.acceptedName) && (
        <div className={`${styles.muted} mt-7 space-y-4 text-sm leading-relaxed`}>
          {quote.notes && <section><h3 className="font-medium">{t("notes")}</h3><p className="whitespace-pre-wrap">{quote.notes}</p></section>}
          {quote.terms && <section><h3 className="font-medium">{t("terms")}</h3><p className="whitespace-pre-wrap">{quote.terms}</p></section>}
          {quote.acceptedName && quote.acceptedAt && <p>{t("document.signed", { name: quote.acceptedName, date: date(quote.acceptedAt) })}</p>}
        </div>
      )}
    </article>
  );
}

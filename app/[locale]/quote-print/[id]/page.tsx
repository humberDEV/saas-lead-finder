import { notFound } from "next/navigation";
import { QuoteDocument } from "@/components/quotes/QuoteDocument";
import { QuotePrint } from "@/components/quotes/QuotePrint";
import styles from "@/components/quotes/QuoteDocument.module.css";
import { db, isQuoteSchemaMissing } from "@/lib/db";
import { UUID_RE } from "@/lib/quotes/model";
import { quoteOwner } from "@/lib/quotes/server";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false, noarchive: true } };

export default async function PrivatePrintPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  if (!UUID_RE.test(params.id)) notFound();
  const user = await quoteOwner();
  if (!user) notFound();
  const quote = await db.quote.get(user.id, params.id).catch((error) => {
    if (isQuoteSchemaMissing(error)) return null;
    throw error;
  });
  if (!quote) notFound();
  if (quote.status === "draft") quote.business = (await db.businessProfile.get(user.id)) ?? quote.business;
  return (
    <main className={`${styles.publicShell} mx-auto max-w-4xl px-3 pb-10 pt-5 sm:px-6 sm:pt-9`} data-quote-print>
      <div className="mb-3 flex justify-end" data-no-print><QuotePrint /></div>
      <QuoteDocument quote={quote} branded heading="h1" />
    </main>
  );
}

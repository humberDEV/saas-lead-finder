import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db, isQuoteSchemaMissing } from "@/lib/db";
import { TOKEN_RE } from "@/lib/quotes/model";
import { PublicQuoteResponse } from "@/components/quotes/PublicQuoteResponse";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: { absolute: "Huntly" },
  description: "",
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
  openGraph: null,
  twitter: null,
  alternates: { canonical: null },
};

export default async function PublicQuotePage(props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  if (!TOKEN_RE.test(params.token)) notFound();
  const quote = await db.quote.publicGet(params.token).catch((error) => {
    if (isQuoteSchemaMissing(error)) return null;
    throw error;
  });
  if (!quote) notFound();
  const {
    number, title, customer, business, validUntil, sentAt, createdAt, items, discount, taxRate,
    currency, notes, terms, status, acceptedAt, acceptedName,
  } = quote;
  return <PublicQuoteResponse token={params.token} initial={{
    number, title, customer,
    business: { ...business, defaultTerms: "" },
    validUntil, sentAt, createdAt, items, discount, taxRate, currency, notes, terms, status, acceptedAt, acceptedName,
  }} />;
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Quote } from "@/lib/quotes/model";
import { quoteInput, quotePrimary, quoteRequest, quoteSecondary } from "./quote-ui";
import { QuoteDocument } from "./QuoteDocument";
import { QuotePrint } from "./QuotePrint";
import styles from "./QuoteDocument.module.css";

type PublicQuote = Omit<Quote, "id" | "leadId" | "publicToken" | "revision" | "rejectionCount" | "rejectionResolvedAt" | "validTimezone" | "updatedAt" | "viewedAt">;

export function PublicQuoteResponse({ initial, token }: { initial: PublicQuote; token: string }) {
  const t = useTranslations("quotes");
  const locale = useLocale();
  const [quote, setQuote] = useState(initial);
  const [action, setAction] = useState<"accept" | "reject" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const rejection = useRef<HTMLParagraphElement>(null);
  const path = `/api/public/quotes/${token}`;
  const active = quote.status === "sent" || quote.status === "viewed";

  useEffect(() => {
    if (initial.status !== "sent") return;
    const sendView = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", sendView);
      fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "view" }) }).catch(() => {});
    };
    document.addEventListener("visibilitychange", sendView);
    sendView();
    return () => document.removeEventListener("visibilitychange", sendView);
  }, [initial.status, path]);

  useEffect(() => {
    if (action === "accept") field.current?.focus();
    if (action === "reject") rejection.current?.focus();
  }, [action]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await quoteRequest<Pick<Quote, "status" | "acceptedAt" | "acceptedName">>(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, name: field.current?.value, locale }),
      });
      setQuote((current) => ({ ...current, ...next }));
      setAction(null);
    } catch (err) {
      setError(err instanceof Error && err.message === "locked" ? t("public.changed") : t("errors.failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={`${styles.publicShell} mx-auto min-h-screen max-w-4xl bg-canvas px-3 pb-10 pt-5 text-ink sm:px-6 sm:pt-9`} data-quote-print>
      <div className="mb-3 flex justify-end" data-no-print><QuotePrint /></div>
      <QuoteDocument quote={quote} branded heading="h1" />
      <section className="mt-5 rounded-[24px] bg-surface p-5 sm:p-6" data-no-print aria-label={t("public.response")}>
        {active ? (
          <>
            <p className="mb-3 text-sm text-ink-muted">{t("public.prompt")}</p>
            {!action ? (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={quotePrimary} onClick={() => setAction("accept")}>{t("public.accept")}</button>
                <button type="button" className={quoteSecondary} onClick={() => setAction("reject")}>{t("public.reject")}</button>
              </div>
            ) : (
              <form onSubmit={submit} method="post" className="space-y-4">
                {action === "accept" ? (
                  <label className="block max-w-sm space-y-1 text-sm">
                    <span>{t("public.signature")}</span>
                    <input ref={field} className={quoteInput} name="name" autoComplete="name" required minLength={2} maxLength={160} />
                  </label>
                ) : <p ref={rejection} tabIndex={-1} className="text-sm">{t("public.rejectPrompt")}</p>}
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy} type="submit" className={quotePrimary}>{t(action === "accept" ? "public.confirmAccept" : "public.confirmReject")}</button>
                  <button disabled={busy} type="button" className={quoteSecondary} onClick={() => { setAction(null); setError(""); }}>{t("cancel")}</button>
                </div>
              </form>
            )}
          </>
        ) : <p role="status" className="text-sm">{t(`public.${quote.status === "draft" ? "expired" : quote.status}`)}</p>}
        {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      </section>
    </main>
  );
}

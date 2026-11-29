"use client";

import { useState } from "react";
import { FilePlus2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { quoteRequest, quoteSecondary } from "./quote-ui";

export function CreateQuoteButton({ leadId, compact = false }: { leadId: string; compact?: boolean }) {
  const locale = useLocale();
  const t = useTranslations("quotes");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { id } = await quoteRequest<{ id: string }>("/api/quotes", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, locale, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      });
      router.push(`/${locale}/quotes/${id}`);
    } catch (err) {
      setError(t(err instanceof Error && err.message === "unavailable" ? "errors.unavailable" : "errors.create"));
      setBusy(false);
    }
  }

  return (
    <div>
      <button type="button" disabled={busy} onClick={create} className={compact
        ? "flex min-h-11 w-full items-center gap-2 rounded-b-[20px] border-t border-line bg-surface-raised px-4 text-left text-sm text-accent-ink hover:bg-line focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
        : quoteSecondary}>
        <FilePlus2 size={16} aria-hidden />{t(busy ? "creating" : "create")}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-danger">{error}</p>}
    </div>
  );
}

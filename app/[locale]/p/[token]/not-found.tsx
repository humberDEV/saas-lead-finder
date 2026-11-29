import { getTranslations } from "next-intl/server";
import { quoteHeading } from "@/components/quotes/quote-ui";

export default async function QuoteNotFound() {
  const t = await getTranslations("quotes");
  return (
    <main className="min-h-screen bg-canvas px-4 py-12 text-ink sm:px-8">
      <div className="mx-auto max-w-xl rounded-[28px] bg-surface p-6 sm:p-8">
        <h1 className={quoteHeading}>{t("public.unavailable")}</h1>
        <p className="mt-2 text-sm text-ink-muted">{t("public.unavailableHint")}</p>
      </div>
    </main>
  );
}

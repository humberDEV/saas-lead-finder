import { getLocale, getTranslations } from "next-intl/server";
import InView from "./InView";
import SellDemo, { type SellCopy } from "./SellDemo";

/** Personalisation: say what you sell once, and the same search is ranked for you. */
export default async function SellSection() {
  const t = await getTranslations("landing.v2.sell");
  const locale = await getLocale();
  const copy: SellCopy = {
    options: t.raw("options") as SellCopy["options"],
    panelTitle: t("panelTitle"),
    noWeb: t("noWeb"),
    hasWeb: t("hasWeb"),
    reviews: t("reviews"),
    rating: t("rating"),
    open: t("open"),
  };

  return (
    <section aria-labelledby="sell-title" className="overflow-hidden bg-canvas font-display text-ink">
      <div className="mx-auto max-w-6xl px-4 pb-24 pt-8 sm:px-6 md:pb-32">
        <div className="max-w-xl">
          <h2 id="sell-title" className="text-balance text-[clamp(2rem,4.4vw,3.5rem)] !font-medium leading-[1.05] tracking-[-0.03em]">
            {t("title")}
          </h2>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-muted">{t("subtitle")}</p>
        </div>
        {/* Slides in from the left as one block. */}
        <InView className="mt-12 transition-[opacity,transform] duration-300 ease-out data-[inview=false]:-translate-x-10 data-[inview=false]:opacity-0">
          <SellDemo copy={copy} locale={locale} />
        </InView>
      </div>
    </section>
  );
}

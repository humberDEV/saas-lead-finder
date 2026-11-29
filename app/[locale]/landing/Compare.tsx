import { getTranslations } from "next-intl/server";
import BeforeAfter from "./BeforeAfter";
import InView from "./InView";
import type { LeadCardCopy } from "./LeadCard";

/** One headline, one drag-to-compare stage. The visual does the talking. */
export default async function Compare() {
  const t = await getTranslations("landing.v2.compare");
  const h = await getTranslations("landing.hero2");

  return (
    <section aria-labelledby="compare-title" className="bg-canvas font-display text-ink">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <h2 id="compare-title" className="text-[clamp(2rem,4.4vw,3.5rem)] !font-medium leading-[1.05] tracking-[-0.03em]">
            {t("title2")}
          </h2>
          <p className="max-w-sm text-base text-ink-muted">{t("subtitle")}</p>
        </div>
        <InView className="mt-10 transition-[clip-path,opacity,transform] duration-300 ease-out [clip-path:inset(0_0_0_0_round_32px)] data-[inview=false]:scale-[0.97] data-[inview=false]:opacity-0 data-[inview=false]:[clip-path:inset(8%_12%_8%_12%_round_32px)]">
          <BeforeAfter
            copy={{
              beforeLabel: t("beforeLabel"),
              beforeTime: t("beforeTime"),
              afterLabel: t("afterLabel"),
              afterTime: t("afterTime"),
              handle: t("handle"),
              tabs: t.raw("tabs") as string[],
              sheetHead: t.raw("sheetHead") as string[],
              note: t("note"),
              draft: t("draft"),
              lead: Object.fromEntries(
                ["leadName", "leadMeta", "leadScoreLabel", "leadNoWeb", "leadMessage", "leadWhatsapp", "leadCall", "leadSave", "sigWeb", "sigWebValue", "sigReviews", "sigRating", "sigPhone", "sigPhoneValue", "msgTime", "stage", "stageNext", "noteLabel"].map((k) => [k, h(k)])
              ) as LeadCardCopy,
            }}
          />
        </InView>
      </div>
    </section>
  );
}

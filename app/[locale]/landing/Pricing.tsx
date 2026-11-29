import { getTranslations } from "next-intl/server";
import LandingPlans from "@/components/pricing/LandingPlans";

/**
 * Real plans from lib/plans.ts (no struck-through prices): Go, Pro and Agency with a
 * monthly / annual switch and a 7-day card trial. Pro sits on the grained field.
 */
export default async function Pricing() {
  const t = await getTranslations("landing.v2.pricing");

  return (
    <section id="precios" aria-labelledby="pricing-title" className="bg-canvas font-display text-ink">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <h2 id="pricing-title" className="max-w-xl text-balance text-[clamp(2rem,4.4vw,3.5rem)] !font-medium leading-[1.05] tracking-[-0.03em]">
            {t("title")}
          </h2>
          <p className="max-w-sm text-[17px] leading-relaxed text-ink-muted">{t("subtitle")}</p>
        </div>

        <LandingPlans />

        <p className="mt-10 text-center text-sm text-ink-faint">{t("note")}</p>
      </div>
    </section>
  );
}

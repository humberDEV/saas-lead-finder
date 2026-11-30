import { getLocale, getTranslations } from "next-intl/server";
import { localCities } from "./local-cities";
import InView from "./InView";
import SectionEdge from "./SectionEdge";
import NicheBuilder from "./NicheBuilder";

/** Popular niches × cities on the purple field: an index people (and search engines) can scan. */
export default async function Niches() {
  const t = await getTranslations("landing.v2.niches");
  const cities = await localCities(await getLocale());

  return (
    <section id="nichos" aria-labelledby="niches-title" className="huntly-grain relative overflow-hidden bg-field font-display text-field-ink">
      <SectionEdge side="top" direction="left" className="text-canvas" />
      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-28 pt-28 sm:px-6 md:pb-36 md:pt-36 lg:grid-cols-[0.75fr_1.25fr] lg:gap-14">
        <div>
          <h2 id="niches-title" className="text-balance text-[clamp(2.25rem,4.8vw,3.75rem)] !font-medium leading-[1.02] tracking-[-0.035em]">
            {t("title")}
          </h2>
          <p className="mt-5 max-w-md text-[17px] leading-relaxed text-field-muted">{t("subtitle")}</p>
        </div>
        {/* Chips cascade in, niches first, then cities. */}
        <InView threshold={0.2} className="min-w-0">
          <NicheBuilder
            copy={{
              nicheLabel: t("nicheLabel"),
              cityLabel: t("cityLabel"),
              search: t.raw("search") as string,
              niches: t.raw("niches") as string[],
              cities,
            }}
          />
        </InView>
      </div>
      <SectionEdge side="bottom" direction="right" className="text-canvas" />
    </section>
  );
}

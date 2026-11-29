import { getTranslations } from "next-intl/server";
import InView from "./InView";
import SectionEdge from "./SectionEdge";
import HeroSearch from "./HeroSearch";

/** Closing call on the field: the same niche + city search as the hero. Focuses in from a blur. */
export default async function FinalCta() {
  const t = await getTranslations("landing.v2.cta");
  const h = await getTranslations("landing.hero2");

  return (
    <section aria-labelledby="cta-title" className="huntly-grain relative overflow-hidden bg-field font-display text-field-ink">
      <SectionEdge side="top" direction="right" className="text-canvas" />
      <InView className="relative mx-auto max-w-4xl px-4 pb-28 pt-32 text-center sm:px-6 md:pb-36 md:pt-44">
        <h2
          id="cta-title"
          className="text-balance text-[clamp(2.5rem,6vw,4.75rem)] !font-medium leading-[1.02] tracking-[-0.035em] transition-[opacity,filter,transform] duration-300 ease-out group-data-[inview=false]:translate-y-4 group-data-[inview=false]:opacity-0 group-data-[inview=false]:blur-md"
        >
          {t("title")}
        </h2>
        <p
          className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-field-muted transition-opacity duration-300 group-data-[inview=false]:opacity-0"
          style={{ transitionDelay: "100ms" }}
        >
          {t("subtitle")}
        </p>
        <div
          className="mt-10 text-left transition-[opacity,transform] duration-300 ease-out group-data-[inview=false]:translate-y-6 group-data-[inview=false]:opacity-0"
          style={{ transitionDelay: "180ms" }}
        >
          <HeroSearch
            labels={{
              niche: h("nicheLabel"),
              city: h("cityLabel"),
              nichePlaceholder: h("nichePlaceholder"),
              cityPlaceholder: h("cityPlaceholder"),
              submit: h("submit"),
            }}
          />
        </div>
        <p className="mt-5 text-[15px] text-field-muted">{h("freeNote")}</p>
      </InView>
      <SectionEdge side="bottom" direction="left" className="text-canvas" />
    </section>
  );
}

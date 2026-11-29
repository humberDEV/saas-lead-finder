import { getTranslations } from "next-intl/server";
import { ArrowUpRight, Plus } from "lucide-react";
import InView from "./InView";

export type FaqItem = { q: string; a: string };

/** Questions written for what people search; native <details>, one open at a time. */
export default async function Faq() {
  const t = await getTranslations("landing.v2.faq");
  const items = t.raw("items") as FaqItem[];

  return (
    <section id="faq" aria-labelledby="faq-title" className="bg-canvas font-display text-ink">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 pb-24 pt-4 sm:px-6 md:pb-32 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2 id="faq-title" className="text-balance text-[clamp(2rem,4.4vw,3.5rem)] !font-medium leading-[1.05] tracking-[-0.03em]">
            {t("title")}
          </h2>
          <p className="mt-4 max-w-sm text-[17px] leading-relaxed text-ink-muted">{t("subtitle")}</p>
          <a
            href="mailto:huntly@outlook.es"
            className="group/mail mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-surface-raised px-5 text-[15px] font-medium transition-colors duration-150 hover:bg-line"
          >
            {t("contact")}
            <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover/mail:-translate-y-0.5 group-hover/mail:translate-x-0.5" aria-hidden />
          </a>
        </div>

        {/* Clip-open entrance from the top. */}
        <InView className="transition-[clip-path,opacity] duration-300 ease-out [clip-path:inset(0_0_0_0)] data-[inview=false]:opacity-0 data-[inview=false]:[clip-path:inset(0_0_70%_0)]">
          <div className="space-y-2">
            {items.map((item) => (
              <details
                key={item.q}
                name="faq"
                className="huntly-faq group/faq rounded-3xl transition-[background-color,box-shadow] duration-200 ease-out hover:bg-surface open:bg-surface open:shadow-soft"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 rounded-3xl px-6 py-5 text-[17px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
                  <h3>{item.q}</h3>
                  <Plus
                    className="h-5 w-5 shrink-0 text-ink-faint transition-transform duration-200 ease-out group-open/faq:rotate-45 group-open/faq:text-accent"
                    aria-hidden
                  />
                </summary>
                {/* Height animates open/closed (see .huntly-faq in globals.css). */}
                <div className="huntly-faq-answer">
                  <div className="min-h-0 overflow-hidden">
                    <p className="px-6 pb-6 text-[15px] leading-relaxed text-ink-muted">{item.a}</p>
                  </div>
                </div>
              </details>
            ))}
          </div>
        </InView>
      </div>
    </section>
  );
}

import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { SignedIn, SignedOut, SignInButton } from "@clerk/nextjs";
import { Check } from "lucide-react";
import { PLANS } from "@/lib/plans";
import InView from "./InView";

const ORDER = ["free", "go", "pro"] as const;
// Full class strings so Tailwind generates them.
const TILT = ["group-data-[inview=false]:-rotate-3", "", "group-data-[inview=false]:rotate-3"];

/**
 * Real plans from lib/plans.ts (no struck-through prices). The middle plan sits
 * on the grained field. Cards rise in tilted and straighten.
 */
export default async function Pricing() {
  const t = await getTranslations("landing.v2.pricing");
  const tp = await getTranslations("plans");

  return (
    <section id="precios" aria-labelledby="pricing-title" className="bg-canvas font-display text-ink">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <h2 id="pricing-title" className="max-w-xl text-balance text-[clamp(2rem,4.4vw,3.5rem)] !font-medium leading-[1.05] tracking-[-0.03em]">
            {t("title")}
          </h2>
          <p className="max-w-sm text-[17px] leading-relaxed text-ink-muted">{t("subtitle")}</p>
        </div>

        <InView as="ul" threshold={0.2} className="mt-12 grid items-stretch gap-5 md:grid-cols-3">
          {ORDER.map((key, i) => {
            const plan = PLANS[key];
            const featured = key === "go";
            const features = (tp.raw(`${key}.features`) as string[]).slice(0, 5);
            const checkout = plan.priceMonthly > 0 ? `/checkout/${key}` : undefined;
            const cta = `inline-flex min-h-12 w-full items-center justify-center rounded-full px-6 text-base font-medium transition-colors duration-150 ${
              featured ? "bg-field-ink text-field hover:bg-field-ink/90" : "bg-surface-raised text-ink hover:bg-line"
            }`;

            return (
              <li
                key={key}
                className={`transition-[opacity,transform] duration-300 ease-out group-data-[inview=false]:translate-y-12 group-data-[inview=false]:opacity-0 ${TILT[i]}`}
                style={{ transitionDelay: `${i * 80}ms` }}
              >
                <article
                  className={`relative flex h-full flex-col rounded-[32px] p-7 transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-1.5 ${
                    featured
                      ? "huntly-grain bg-field text-field-ink shadow-soft-lg hover:shadow-float md:-my-3 md:py-10"
                      : "bg-surface shadow-soft hover:shadow-soft-lg"
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-[21px] font-medium">{tp(`${key}.name`)}</h3>
                    {featured && <span className="text-sm text-field-muted">{t("popular")}</span>}
                  </div>
                  <p className="mt-6 flex items-baseline gap-1">
                    <span className="text-[56px] font-medium leading-none tracking-[-0.04em] tabular-nums">${plan.priceMonthly}</span>
                    <span className={featured ? "text-field-muted" : "text-ink-muted"}>{t("perMonth")}</span>
                  </p>
                  <p className={`mt-3 text-[15px] ${featured ? "text-field-muted" : "text-ink-muted"}`}>
                    {t("searches", { n: plan.searches })} · {tp(`${key}.desc`)}
                  </p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {features.map((f) => (
                      <li key={f} className="flex items-start gap-3 text-[15px] leading-snug">
                        <Check
                          className={`mt-0.5 h-4 w-4 shrink-0 ${featured ? "text-field-accent" : "text-success"}`}
                          strokeWidth={2}
                          aria-hidden
                        />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-8">
                    <SignedOut>
                      <SignInButton mode="modal" {...(checkout ? { forceRedirectUrl: checkout } : {})}>
                        <button type="button" className={cta}>{tp(`${key}.cta`)}</button>
                      </SignInButton>
                    </SignedOut>
                    <SignedIn>
                      <Link href={checkout ?? "/dashboard"} className={cta}>
                        {tp(`${key}.cta`)}
                      </Link>
                    </SignedIn>
                  </div>
                </article>
              </li>
            );
          })}
        </InView>
        <p className="mt-8 text-center text-sm text-ink-faint">{t("note")}</p>
      </div>
    </section>
  );
}

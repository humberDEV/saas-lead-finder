"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import InView from "@/app/[locale]/landing/InView";
import { PAID_PLANS, PLANS, TRIAL_DAYS, pricePerMonth, type BillingInterval, type PlanKey } from "@/lib/plans";
import BillingToggle from "./BillingToggle";
import PopularStamp from "./PopularStamp";

// Full class strings so Tailwind generates them.
const TILT = ["group-data-[inview=false]:-rotate-3", "", "group-data-[inview=false]:rotate-3"];

export type PlanActionArgs = { plan: PlanKey; interval: BillingInterval; featured: boolean; className: string };

/**
 * Go, Pro and Agency with a monthly / annual switch. Pro sits on the grained field
 * with the turning stamp. No struck-through prices: annual states its total and saving.
 */
export default function PlanCards({
  renderAction,
  currentPlan,
  featured = "pro",
  defaultInterval = "monthly",
  trial = true,
  className = "",
}: {
  renderAction: (args: PlanActionArgs) => ReactNode;
  currentPlan?: string;
  featured?: PlanKey;
  defaultInterval?: BillingInterval;
  /** Show the 7-day trial line (only to people who can still start one). */
  trial?: boolean;
  className?: string;
}) {
  const t = useTranslations("planCards");
  const tf = useTranslations("appPricing.plans");
  const [interval, setBilling] = useState<BillingInterval>(defaultInterval);

  return (
    <div className={className}>
      <div className="flex justify-center">
        <BillingToggle value={interval} onChange={setBilling} />
      </div>

      <InView as="ul" threshold={0.15} className="mt-12 grid items-stretch gap-5 md:grid-cols-3">
        {PAID_PLANS.map((key, i) => {
          const plan = PLANS[key];
          const isFeatured = key === featured;
          const price = pricePerMonth(key, interval);
          const yearly = plan.priceAnnual * 12;
          const saving = (plan.priceMonthly - plan.priceAnnual) * 12;
          const features = tf.raw(`${key}.features`) as string[];
          const muted = isFeatured ? "text-field-muted" : "text-ink-muted";
          const cta = `inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-base font-medium transition-colors duration-150 ${
            isFeatured ? "bg-field-ink text-field hover:bg-field-ink/90" : "bg-surface-raised text-ink hover:bg-line"
          }`;

          return (
            <li
              key={key}
              className={`transition-[opacity,transform] duration-300 ease-out group-data-[inview=false]:translate-y-12 group-data-[inview=false]:opacity-0 ${TILT[i]}`}
              style={{ transitionDelay: `${i * 80}ms` }}
            >
              <article
                className={`huntly-sheen group/card relative flex h-full flex-col overflow-visible rounded-[32px] p-7 transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-1.5 ${
                  isFeatured
                    ? "huntly-grain bg-field text-field-ink shadow-soft-lg hover:shadow-float md:-my-4 md:py-11"
                    : "bg-surface text-ink shadow-soft hover:shadow-soft-lg"
                }`}
              >
                {isFeatured && (
                  <div className="absolute -right-2 -top-7 z-10 rotate-12 transition-transform duration-200 ease-out group-hover/card:-rotate-6 group-hover/card:scale-105 sm:-right-6">
                    <PopularStamp label={t("popular")} size={84} />
                  </div>
                )}
                <div className="relative flex items-baseline justify-between gap-3 pr-16">
                  <h3 className="text-[21px] font-medium">{plan.displayName}</h3>
                  {currentPlan === key && <span className={`text-sm ${muted}`}>{t("current")}</span>}
                </div>

                <p className="relative mt-6 flex items-baseline gap-1">
                  <span key={`${key}-${interval}`} className="inline-block animate-rise-in text-[56px] font-medium leading-none tracking-[-0.02em]">${price}</span>
                  <span className={`ml-0.5 ${muted}`}>{t("perMonth")}</span>
                </p>
                <p className={`relative mt-2 min-h-[1.5rem] text-sm ${muted}`}>
                  {interval === "annual" ? t("billedAnnually", { total: yearly, saving }) : t("billedMonthly")}
                </p>
                {trial && (
                  <p className={`relative mt-1 text-sm ${isFeatured ? "text-field-accent" : "text-success"}`}>{t("trialLine", { days: TRIAL_DAYS })}</p>
                )}
                <p className={`relative mt-4 text-[15px] leading-snug ${muted}`}>{tf(`${key}.desc`)}</p>

                <ul className="relative mt-6 flex-1 space-y-3">
                  {features.map((feature) => (
                    <li key={feature} className="flex items-start gap-3 text-[15px] leading-snug">
                      <Check className={`mt-0.5 h-4 w-4 shrink-0 ${isFeatured ? "text-field-accent" : "text-success"}`} strokeWidth={2} aria-hidden />
                      {feature}
                    </li>
                  ))}
                </ul>

                <div className="relative mt-8">{renderAction({ plan: key, interval, featured: isFeatured, className: cta })}</div>
              </article>
            </li>
          );
        })}
      </InView>
    </div>
  );
}

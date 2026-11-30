"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Show, SignInButton } from "@clerk/nextjs";
import { ArrowRight } from "lucide-react";
import { TRIAL_DAYS } from "@/lib/plans";
import PlanCards from "./PlanCards";

/** Landing plans: sign up (or go straight) to checkout with the chosen interval. */
export default function LandingPlans() {
  const t = useTranslations("planCards");
  return (
    <PlanCards
      className="mt-12"
      renderAction={({ plan, interval, className }) => {
        const href = `/checkout/${plan}?interval=${interval}`;
        const label = (
          <>
            {t("ctaTrial", { days: TRIAL_DAYS })}
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/card:translate-x-0.5" strokeWidth={1.75} aria-hidden />
          </>
        );
        return (
          <>
            <Show when="signed-out">
              <SignInButton mode="redirect" forceRedirectUrl={href} signUpForceRedirectUrl={href}>
                <button type="button" className={className}>{label}</button>
              </SignInButton>
            </Show>
            <Show when="signed-in">
              <Link href={href} className={className}>{label}</Link>
            </Show>
          </>
        );
      }}
    />
  );
}

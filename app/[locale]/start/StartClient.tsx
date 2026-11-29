"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useClerk } from "@clerk/nextjs";
import { ArrowRight, Loader2 } from "lucide-react";
import PlanCards from "@/components/pricing/PlanCards";
import { PLANS, TRIAL_DAYS, type BillingInterval, type PlanKey } from "@/lib/plans";

export default function StartClient({
  sessionId, trialEligible, savedLeads,
}: {
  sessionId: string | null;
  trialEligible: boolean;
  savedLeads: number;
}) {
  const t = useTranslations("start");
  const tc = useTranslations("planCards");
  const router = useRouter();
  const { signOut } = useClerk();
  const [loading, setLoading] = useState<PlanKey | null>(null);
  const [error, setError] = useState(false);
  const [activation, setActivation] = useState<"idle" | "working" | "slow">(sessionId ? "working" : "idle");

  // Back from Stripe: confirm the session, then into the app.
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let attempts = 0;
    const tryConfirm = async () => {
      attempts += 1;
      try {
        const res = await fetch("/api/stripe/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId }),
        });
        const data = await res.json();
        if (data.active) {
          if (!cancelled) router.replace("/dashboard?welcome=1");
          return;
        }
      } catch {
        /* retry below */
      }
      if (cancelled) return;
      if (attempts >= 4) setActivation("slow");
      if (attempts < 10) window.setTimeout(tryConfirm, 1500);
    };
    tryConfirm();
    return () => { cancelled = true; };
  }, [router, sessionId]);

  async function checkout(planKey: PlanKey, interval: BillingInterval) {
    setLoading(planKey);
    setError(false);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planKey, interval, source: "start" }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else { setError(true); setLoading(null); }
    } catch {
      setError(true);
      setLoading(null);
    }
  }

  if (activation !== "idle") {
    return (
      <div className="huntly-portal flex min-h-dvh flex-col items-center justify-center gap-5 px-5 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-accent" />
        <div>
          <p className="font-display text-2xl font-medium text-ink">{t("activatingTitle")}</p>
          <p className="mt-2 text-[15px] text-ink-muted">{activation === "slow" ? t("activatingSlow") : t("activatingBody")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="huntly-portal min-h-dvh">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-6 sm:px-8">
        <span className="font-display text-[22px] font-medium tracking-[-0.02em] text-ink">Hunt<span className="text-accent">ly</span></span>
        <button type="button" onClick={() => signOut({ redirectUrl: "/" })} className="text-sm text-ink-muted transition-colors duration-150 hover:text-ink">
          {t("signOut")}
        </button>
      </header>

      <main className="mx-auto w-full max-w-6xl px-5 pb-24 pt-6 sm:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="font-display text-[clamp(34px,4.4vw,56px)] font-medium leading-[1.04] tracking-[-0.03em] text-ink">
            {trialEligible ? t("title", { days: TRIAL_DAYS }) : t("titleNoTrial")}
          </h1>
          <p className="mt-4 text-[17px] leading-relaxed text-ink-muted">
            {savedLeads > 0 ? t("subtitleSaved", { count: savedLeads }) : t("subtitle")}
          </p>
        </div>

        {error && <p role="alert" className="mt-6 text-center text-sm text-danger">{t("checkoutError")}</p>}

        <PlanCards
          className="mt-12"
          trial={trialEligible}
          renderAction={({ plan, interval, className }) => (
            <button type="button" onClick={() => checkout(plan, interval)} disabled={!!loading} className={`${className} disabled:opacity-60`} data-ml-goal="checkout_click" data-ml-goal-plan={plan}>
              {loading === plan ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                <>
                  {trialEligible ? tc("ctaTrial", { days: TRIAL_DAYS }) : tc("continueWith", { plan: PLANS[plan].displayName })}
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover/card:translate-x-0.5" strokeWidth={1.75} />
                </>
              )}
            </button>
          )}
        />

        <p className="mx-auto mt-10 max-w-xl text-center text-sm leading-relaxed text-ink-faint">
          {trialEligible ? tc("trialNote", { days: TRIAL_DAYS }) : t("noTrialNote")}
        </p>
      </main>
    </div>
  );
}

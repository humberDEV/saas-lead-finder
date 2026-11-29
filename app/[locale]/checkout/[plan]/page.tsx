"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

const VALID_PLANS = ["go", "pro", "agency"];

export default function CheckoutRedirectPage() {
  const params = useParams();
  const plan = params.plan as string;
  const t = useTranslations("start");
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!VALID_PLANS.includes(plan)) {
      setError(true);
      return;
    }
    fetch("/api/stripe/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        planKey: plan,
        interval: new URLSearchParams(window.location.search).get("interval") === "annual" ? "annual" : "monthly",
        source: "landing",
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.url) window.location.href = data.url;
        else setError(true);
      })
      .catch(() => setError(true));
  }, [plan]);

  if (error) {
    return (
      <div className="huntly-portal flex min-h-dvh items-center justify-center px-5">
        <div className="text-center">
          <p className="mb-4 text-[15px] text-ink-muted">{t("checkoutError")}</p>
          <Link href="/start" className="inline-flex h-11 items-center rounded-full bg-surface-raised px-5 text-sm text-ink transition-colors duration-150 hover:bg-line">
            {t("seePlans")}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="huntly-portal flex min-h-dvh flex-col items-center justify-center gap-4">
      <Loader2 className="h-7 w-7 animate-spin text-accent" />
      <p className="text-[15px] text-ink-muted">{t("preparing")}</p>
    </div>
  );
}

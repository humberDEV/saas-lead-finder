import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { TRIAL_DAYS } from "@/lib/plans";

/** One quiet screen for signing in or up: logo, the form, one line. */
export default async function AuthShell({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("auth");
  return (
    <div className="huntly-portal flex min-h-dvh flex-col items-center justify-center px-5 py-12">
      <Link href="/" className="mb-8 font-display text-[24px] font-medium tracking-[-0.02em] text-ink">
        Hunt<span className="text-accent">ly</span>
      </Link>
      <div className="w-full max-w-[400px] animate-rise-in">{children}</div>
      <p className="mt-6 max-w-[400px] text-center text-sm text-ink-faint">{t("trialLine", { days: TRIAL_DAYS })}</p>
    </div>
  );
}

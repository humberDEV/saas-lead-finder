import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import { TRIAL_DAYS } from "@/lib/plans";

/**
 * Sign-in / sign-up frame: the product on the grained field on the left,
 * the form on the right. Below lg only the form, with the promise under it.
 */
export default async function AuthShell({ children, mode }: { children: React.ReactNode; mode: "sign-in" | "sign-up" }) {
  const t = await getTranslations("auth");
  const queue = t.raw("queue") as { name: string; when: string; overdue?: boolean }[];
  const points = t.raw("points") as string[];

  return (
    <div className="huntly-portal grid min-h-dvh lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="huntly-grain relative hidden overflow-hidden bg-field text-field-ink lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <Link href="/" className="relative font-display text-[22px] font-medium tracking-[-0.02em]">
          Hunt<span className="text-field-accent">ly</span>
        </Link>

        <div className="relative max-w-lg">
          <h1 className="font-display text-[clamp(36px,3.6vw,54px)] font-medium leading-[1.04] tracking-[-0.03em]">{t("headline")}</h1>
          <ul className="mt-8 space-y-3">
            {points.map((point) => (
              <li key={point} className="flex items-start gap-3 text-[17px] leading-snug text-field-muted">
                <Check className="mt-1 h-4 w-4 shrink-0 text-field-accent" strokeWidth={2} aria-hidden />
                {point}
              </li>
            ))}
          </ul>

          {/* A glimpse of the product: the morning list */}
          <div className="mt-12 max-w-md rotate-[-1.5deg] rounded-[28px] bg-surface p-6 text-ink shadow-float-lg transition-transform duration-300 ease-out hover:rotate-0">
            <div className="flex items-baseline justify-between">
              <p className="text-[17px] font-medium">{t("queueTitle")}</p>
              <p className="text-sm text-ink-faint">{t("queueCount", { count: queue.length })}</p>
            </div>
            <ul className="mt-4 space-y-1">
              {queue.map((item, i) => (
                <li key={item.name} className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5 animate-rise-in" style={{ animationDelay: `${200 + i * 90}ms` }}>
                  <span className="truncate text-[15px]">{item.name}</span>
                  <span className={`shrink-0 text-xs ${item.overdue ? "text-warning" : "text-ink-faint"}`}>{item.when}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 inline-flex h-10 items-center rounded-full bg-accent px-5 text-sm font-medium text-on-accent">{t("queueCta")}</div>
          </div>
        </div>

        <p className="relative text-sm text-field-muted">{t("trialLine", { days: TRIAL_DAYS })}</p>
      </aside>

      <main className="flex min-h-dvh flex-col items-center justify-center px-5 py-12 sm:px-10">
        <Link href="/" className="mb-10 font-display text-[22px] font-medium tracking-[-0.02em] text-ink lg:hidden">
          Hunt<span className="text-accent">ly</span>
        </Link>
        <div className="w-full max-w-[400px]">{children}</div>
        <p className="mt-8 max-w-[400px] text-center text-sm text-ink-faint lg:hidden">{t("trialLine", { days: TRIAL_DAYS })}</p>
        <p className="mt-4 text-center text-sm text-ink-muted">
          {mode === "sign-in" ? t("noAccount") : t("haveAccount")}{" "}
          <Link href={mode === "sign-in" ? "/sign-up" : "/sign-in"} className="text-accent-ink transition-colors duration-150 hover:text-ink">
            {mode === "sign-in" ? t("toSignUp") : t("toSignIn")}
          </Link>
        </p>
      </main>
    </div>
  );
}

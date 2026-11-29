import { getLocale, getTranslations } from "next-intl/server";
import { toNote } from "@/lib/score";
import NoteGauge from "@/components/NoteGauge";
import { LeadPhoto } from "./lead-photos";
import HeroSearch from "./HeroSearch";
import RotatingWord from "./RotatingWord";
import SiteNav from "./SiteNav";
import SectionEdge from "./SectionEdge";
import LeadCard, { type LeadCardCopy } from "./LeadCard";

/** Real platform figures provided by the owner. */
const STATS = { users: 3363, businesses: 69644 };

/** Synthetic example rows for the product cards. */
const RESULTS = [
  { name: "Barbería El Rincón", score: 95, reviews: 112 },
  { name: "Barber Shop Ruzafa", score: 95, reviews: 58 },
  { name: "Navaja & Co.", score: 80, reviews: 260 },
  { name: "Peluquería Toni", score: 60, reviews: 7 },
];

export default async function Hero() {
  const t = await getTranslations("landing.hero2");
  const locale = await getLocale();
  // es-ES skips the separator on 4-digit numbers; force it so 3.363 and 69.644 read alike.
  const sep = locale === "es" ? "." : ",";
  const leadCopy = Object.fromEntries(
    ["leadName", "leadMeta", "leadScoreLabel", "leadNoWeb", "leadMessage", "leadWhatsapp", "leadCall", "leadSave", "sigWeb", "sigWebValue", "sigReviews", "sigRating", "sigPhone", "sigPhoneValue", "msgTime", "stage", "stageNext", "noteLabel"].map((k) => [k, t(k)])
  ) as LeadCardCopy;
  const n = (v: number) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, sep);

  return (
    <>
    <SiteNav
      locale={locale}
      labels={{
        howItWorks: t("nav.howItWorks"),
        pricing: t("nav.pricing"),
        agencies: t("nav.agencies"),
        guide: t("nav.guide"),
        signIn: t("nav.signIn"),
        start: t("nav.start"),
        dashboard: t("nav.dashboard"),
        themeToDark: t("nav.themeToDark"),
        themeToLight: t("nav.themeToLight"),
      }}
    />
    <div className="huntly-grain relative overflow-hidden bg-field font-display text-field-ink">
      {/* Spacer for the fixed nav, which lives outside this stacking context */}
      <div className="h-16 sm:h-20" aria-hidden />

      <section className="mx-auto max-w-6xl px-4 pb-0 pt-12 text-center sm:px-6 sm:pt-16">
        <h1 style={{ animationDelay: "0ms" }} className="animate-hero-in mx-auto max-w-6xl text-balance text-[clamp(2.75rem,7vw,5.75rem)] !font-medium leading-[1.02] tracking-[-0.035em] text-field-ink">
          <span className="md:block">
            {t("titleBefore")} <RotatingWord words={t.raw("titleWords") as string[]} />
          </span>{" "}
          <span className="md:block">{t("titleMid")}</span>
          {t("titleAfter") && (
            <>
              {" "}
              <span className="md:block">{t("titleAfter")}</span>
            </>
          )}
        </h1>
        <p style={{ animationDelay: "90ms" }} className="animate-hero-in mx-auto mt-6 max-w-2xl text-[17px] leading-relaxed text-field-muted sm:text-lg">
          {t("subtitle")}
        </p>

        <div style={{ animationDelay: "180ms" }} className="animate-hero-in mt-10 text-left">
          <HeroSearch
            labels={{
              niche: t("nicheLabel"),
              city: t("cityLabel"),
              nichePlaceholder: t("nichePlaceholder"),
              cityPlaceholder: t("cityPlaceholder"),
              submit: t("submit"),
            }}
          />
        </div>

        <dl style={{ animationDelay: "260ms" }} className="animate-hero-in mx-auto mt-6 flex max-w-3xl flex-wrap items-center justify-center gap-x-8 gap-y-2 text-[15px] text-field-muted">
          <div className="flex items-baseline gap-2">
            <dt className="sr-only">{t("statUsers")}</dt>
            <dd className="tabular-nums text-field-ink">{n(STATS.users)}</dd>
            <dd>{t("statUsers")}</dd>
          </div>
          <div className="flex items-baseline gap-2">
            <dt className="sr-only">{t("statBusinesses")}</dt>
            <dd className="tabular-nums text-field-ink">{n(STATS.businesses)}</dd>
            <dd>{t("statBusinesses")}</dd>
          </div>
          <div>{t("freeNote")}</div>
        </dl>

        {/* Product preview: synthetic example data */}
        <div className="relative z-10 mx-auto mt-14 max-w-5xl pb-16 text-left sm:mt-20 sm:pb-20 lg:min-h-[320px]" aria-label={t("example")} role="img">
          {/* Search results */}
          <div className="huntly-parallax-fast absolute left-0 top-10 z-0 hidden hover:z-20 lg:block">
          <article style={{ animationDelay: "160ms" }} className="relative w-[340px] -rotate-2 animate-rise-in transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-2 hover:rotate-0 hover:shadow-soft-lg rounded-[28px] bg-surface p-6 text-ink shadow-soft">
            <p className="text-[15px] font-medium">{t("searchCardTitle")}</p>
            <p className="mt-1 text-sm text-ink-muted">{t("searchCardMeta")}</p>
            <ul className="mt-4 space-y-1">
              {RESULTS.map((r) => (
                <li key={r.name} className="-mx-2 flex items-center justify-between gap-3 rounded-md px-2 py-2.5 text-sm transition-colors duration-150 hover:bg-surface-raised">
                  <span className="flex min-w-0 items-center gap-3">
                    <LeadPhoto name={r.name} size={32} />
                    <span className="truncate">{r.name}</span>
                  </span>
                  <NoteGauge note={toNote(r.score)} size={40} />
                </li>
              ))}
            </ul>
          </article>
          </div>

          {/* Lead card */}
          <div style={{ animationDelay: "60ms" }} className="relative z-10 mx-auto w-full max-w-[420px] animate-rise-in rounded-[28px] transition-transform duration-200 ease-out hover:-translate-y-2">
            <LeadCard copy={leadCopy} />
          </div>

          {/* Portfolio / CRM */}
          <div className="huntly-parallax-slow absolute right-0 top-10 z-0 hidden hover:z-20 lg:block">
          <article style={{ animationDelay: "240ms" }} className="relative w-[320px] rotate-2 animate-rise-in transition-[transform,box-shadow] duration-200 ease-out hover:-translate-y-2 hover:rotate-0 hover:shadow-soft-lg rounded-[28px] bg-surface p-6 text-ink shadow-soft">
            <p className="text-[15px] font-medium">{t("crmTitle")}</p>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              {[
                [t("crmPending"), 24],
                [t("crmContact"), 9],
                [t("crmClosed"), 3],
              ].map(([label, count]) => (
                <div key={label as string} className="rounded-2xl bg-surface-raised px-2 py-3">
                  <dd className="text-2xl font-medium leading-none tabular-nums">{count}</dd>
                  <dt className="mt-1.5 text-xs text-ink-muted">{label}</dt>
                </div>
              ))}
            </dl>
            <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-surface-raised">
              <div className="h-full w-[25%] rounded-full bg-accent" />
            </div>
          </article>
          </div>
        </div>
      </section>
      <SectionEdge side="bottom" direction="left" className="z-[1] text-canvas" />
    </div>
    </>
  );
}

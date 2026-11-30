import { getTranslations } from "next-intl/server";
import { ArrowRight, Check, MousePointer2, Search } from "lucide-react";
import { Show, SignInButton } from "@clerk/nextjs";
import Link from "next/link";
import InView from "./InView";

type Step = { title: string; desc: string };

const VIDEO = "https://res.cloudinary.com/dkdzun2xd/video/upload/v1783957970/demo_huntly_gdszbm.mp4";

/**
 * The real demo video in a browser frame that overhangs a grained purple block,
 * with the three moments of the flow floating over it as stacked chips.
 */
export default async function HowItWorks() {
  const t = await getTranslations("landing.v2.how");
  const steps = t.raw("steps") as Step[];

  const chip =
    "flex items-center gap-3 rounded-full bg-surface py-2.5 pl-3 pr-5 text-[15px] text-ink shadow-soft transition-[transform,box-shadow,opacity] duration-300 ease-out hover:-translate-y-1 hover:rotate-0 hover:shadow-soft-lg";
  const cta =
    "group/cta inline-flex min-h-12 items-center gap-2 rounded-full bg-accent px-6 text-base font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover";

  return (
    <section id="como-funciona" aria-labelledby="how-title" className="overflow-hidden bg-canvas font-display text-ink">
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 py-20 sm:px-6 md:py-28 lg:grid-cols-[1.25fr_1fr] lg:gap-16">
        {/* Visual */}
        <InView className="relative">
          {/* Purple block bleeding off the left edge */}
          <div
            aria-hidden
            className="huntly-grain absolute -left-[100vw] bottom-[-8%] right-[22%] top-[14%] rounded-r-[40px] bg-field"
          />

          <figure className="relative ml-auto w-full max-w-[640px] origin-bottom transition-[transform,opacity] duration-300 ease-out group-data-[inview=false]:opacity-0 group-data-[inview=false]:[transform:perspective(1200px)_rotateX(16deg)_translateY(40px)] overflow-hidden rounded-[28px] bg-surface p-2 shadow-soft-lg">
            <div className="flex h-8 items-center gap-1.5 px-2" aria-hidden>
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="h-2.5 w-2.5 rounded-full bg-line" />
              <span className="ml-3 truncate rounded-md bg-surface-raised px-3 py-0.5 text-xs text-ink-faint">tryhuntly.com/search</span>
            </div>
            <video
              className="block aspect-[16/10] w-full rounded-[20px] bg-surface-raised object-cover"
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
              aria-label={t("videoLabel")}
              src={VIDEO}
            />
            <figcaption className="sr-only">{t("videoLabel")}</figcaption>
          </figure>

          {/* Floating moments of the flow */}
          <div className="relative mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap lg:absolute lg:-left-6 lg:bottom-[-6%] lg:mt-0 lg:w-[260px] lg:flex-col">
            <div
              className={`${chip} -rotate-2 opacity-100 lg:translate-x-0 lg:group-data-[inview=false]:-translate-x-6 lg:group-data-[inview=false]:opacity-0`}
              style={{ transitionDelay: "0ms" }}
            >
              <Search className="h-4 w-4 shrink-0 text-ink-faint" aria-hidden />
              {t("chipSearch")}
            </div>
            <div
              className={`${chip} rotate-1 lg:ml-8 lg:group-data-[inview=false]:-translate-x-6 lg:group-data-[inview=false]:opacity-0`}
              style={{ transitionDelay: "90ms" }}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-success text-sm font-medium tabular-nums text-canvas">10</span>
              {t("chipScore").replace(/^10\s·\s/, "")}
            </div>
            <div
              className={`${chip} relative -rotate-1 lg:ml-3 lg:group-data-[inview=false]:-translate-x-6 lg:group-data-[inview=false]:opacity-0`}
              style={{ transitionDelay: "180ms" }}
            >
              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-success text-canvas">
                <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden />
              </span>
              {t("chipSent")}
              <MousePointer2
                className="absolute -bottom-4 right-6 h-6 w-6 animate-cursor-tap fill-ink text-surface drop-shadow-sm"
                aria-hidden
              />
            </div>
          </div>
        </InView>

        {/* Steps */}
        <div>
          <h2 id="how-title" className="text-balance text-[clamp(2rem,4vw,3.25rem)] !font-medium leading-[1.05] tracking-[-0.03em]">
            {t("title")}
          </h2>
          <InView as="ol" className="mt-10 space-y-8">
            {steps.map((s, i) => (
              <li
                key={s.title}
                className="grid grid-cols-[2.5rem_1fr] gap-4 transition-[opacity,transform] duration-300 ease-out group-data-[inview=false]:translate-x-8 group-data-[inview=false]:opacity-0"
                style={{ transitionDelay: `${120 + i * 110}ms` }}
              >
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-raised text-base tabular-nums text-ink-muted"
                  aria-hidden
                >
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-xl font-medium leading-tight">{s.title}</h3>
                  <p className="mt-2 text-base leading-relaxed text-ink-muted">{s.desc}</p>
                </div>
              </li>
            ))}
          </InView>
          <div className="mt-10">
            <Show when="signed-out">
              <SignInButton mode="redirect" forceRedirectUrl="/search">
                <button type="button" className={cta}>
                  {t("cta")} <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover/cta:translate-x-1" aria-hidden />
                </button>
              </SignInButton>
            </Show>
            <Show when="signed-in">
              <Link href="/search" className={cta}>
                {t("cta")} <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover/cta:translate-x-1" aria-hidden />
              </Link>
            </Show>
          </div>
        </div>
      </div>
    </section>
  );
}

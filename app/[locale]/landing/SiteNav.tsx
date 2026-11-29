"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SignedIn, SignedOut, SignInButton, SignUpButton } from "@clerk/nextjs";
import { ArrowUpRight } from "lucide-react";
import ThemeToggle from "./ThemeToggle";

type Labels = {
  howItWorks: string;
  pricing: string;
  agencies: string;
  guide: string;
  signIn: string;
  start: string;
  dashboard: string;
  themeToDark: string;
  themeToLight: string;
};

/**
 * Sits flush on the purple field at the top. Once the page scrolls, it detaches
 * into a floating frosted bar with a hairline border and a soft shadow.
 */
export default function SiteNav({ labels, locale }: { labels: Labels; locale: string }) {
  const [floating, setFloating] = useState(false);

  useEffect(() => {
    const onScroll = () => setFloating(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const link = `rounded-md px-3 py-2 text-[15px] transition-colors duration-200 ${
    floating ? "text-ink-muted hover:text-ink" : "text-field-muted hover:text-field-ink"
  }`;
  const primary = `inline-flex min-h-10 items-center gap-1.5 rounded-lg px-4 text-[15px] font-medium transition-colors duration-200 ${
    floating ? "bg-accent text-on-accent hover:bg-accent-hover" : "bg-field-ink text-field hover:opacity-90"
  }`;

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-50 px-3 font-display sm:px-4">
        <header
          className={`mx-auto flex max-w-6xl items-center gap-2 border transition-[margin,height,padding,background-color,border-color,box-shadow,border-radius,backdrop-filter] duration-300 ease-out ${
            floating
              ? "mt-3 h-14 rounded-xl border-line/80 bg-surface/85 px-3 shadow-float [-webkit-backdrop-filter:blur(16px)] [backdrop-filter:blur(16px)] sm:px-4"
              : "mt-0 h-16 rounded-none border-transparent bg-transparent px-1 [-webkit-backdrop-filter:blur(0px)] [backdrop-filter:blur(0px)] sm:h-20 sm:px-2"
          }`}
        >
          <Link
            href="#"
            className={`mr-4 text-[22px] font-medium tracking-[-0.02em] transition-colors duration-200 ${
              floating ? "text-ink" : "text-field-ink"
            }`}
          >
            Hunt<span className={`transition-colors duration-200 ${floating ? "text-accent" : "text-field-accent"}`}>ly</span>
          </Link>
          <nav aria-label="Principal" className="hidden items-center md:flex">
            <Link href="#como-funciona" className={link}>{labels.howItWorks}</Link>
            <Link href="#precios" className={link}>{labels.pricing}</Link>
            <Link href={`/${locale}/para-agencias`} className={link}>{labels.agencies}</Link>
            <Link href={`/${locale}/blog/conseguir-clientes-web`} className={link}>{labels.guide}</Link>
          </nav>
          <span className="flex-1" />
          <ThemeToggle
            labels={{ toDark: labels.themeToDark, toLight: labels.themeToLight }}
            className={floating ? "text-ink-muted hover:bg-surface-raised hover:text-ink" : "text-field-muted hover:bg-field-ink/10 hover:text-field-ink"}
          />
          <SignedOut>
            <SignInButton mode="redirect">
              <button
                type="button"
                className={`hidden min-h-10 items-center rounded-lg border px-4 text-[15px] transition-colors duration-200 sm:inline-flex ${
                  floating
                    ? "border-line text-ink hover:bg-surface-raised"
                    : "border-field-ink/30 text-field-ink hover:border-field-ink/60"
                }`}
              >
                {labels.signIn}
              </button>
            </SignInButton>
            <SignUpButton mode="redirect">
              <button type="button" className={primary}>
                {labels.start} <ArrowUpRight className="h-4 w-4" aria-hidden />
              </button>
            </SignUpButton>
          </SignedOut>
          <SignedIn>
            <Link href="/dashboard" className={primary}>
              {labels.dashboard} <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
          </SignedIn>
        </header>
      </div>
    </>
  );
}

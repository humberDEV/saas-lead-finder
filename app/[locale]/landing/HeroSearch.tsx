"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Show, SignInButton } from "@clerk/nextjs";
import { ArrowRight, MapPin, Search } from "lucide-react";

type Labels = {
  niche: string;
  city: string;
  nichePlaceholder: string;
  cityPlaceholder: string;
  submit: string;
};

/** Niche + city search. Signed-out visitors sign in first and land on /search prefilled. */
export default function HeroSearch({ labels }: { labels: Labels }) {
  const router = useRouter();
  const [niche, setNiche] = useState("");
  const [city, setCity] = useState("");

  const params = new URLSearchParams();
  if (niche.trim()) params.set("niche", niche.trim());
  if (city.trim()) params.set("city", city.trim());
  const target = `/search${params.size ? `?${params}` : ""}`;

  const field = "flex min-w-0 flex-1 items-center gap-3 px-4 py-3 sm:py-0";
  const input =
    "w-full min-w-0 bg-transparent text-base text-ink placeholder:text-ink-faint focus:outline-none";
  const button =
    "group inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-accent px-6 text-base font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover sm:w-auto";

  const arrow =
    "h-4 w-4 animate-arrow-nudge transition-transform duration-150 group-hover:translate-x-1 group-hover:animate-none";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        router.push(target);
      }}
      className="mx-auto flex w-full max-w-3xl flex-col gap-2 rounded-[22px] bg-surface p-2 shadow-soft-lg sm:flex-row sm:items-stretch sm:gap-0"
    >
      <label className={field}>
        <Search className="h-5 w-5 shrink-0 text-ink-faint" aria-hidden />
        <span className="sr-only">{labels.niche}</span>
        <input
          className={input}
          value={niche}
          onChange={(e) => setNiche(e.target.value)}
          placeholder={labels.nichePlaceholder}
          autoComplete="off"
        />
      </label>
      <span className="mx-4 h-px bg-line sm:mx-0 sm:my-2 sm:h-auto sm:w-px" aria-hidden />
      <label className={field}>
        <MapPin className="h-5 w-5 shrink-0 text-ink-faint" aria-hidden />
        <span className="sr-only">{labels.city}</span>
        <input
          className={input}
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder={labels.cityPlaceholder}
          autoComplete="address-level2"
        />
      </label>
      <Show when="signed-out">
        <SignInButton mode="redirect" forceRedirectUrl={target}>
          <button type="button" className={button}>
            {labels.submit}
            <ArrowRight className={arrow} aria-hidden />
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <button type="submit" className={button}>
          {labels.submit}
          <ArrowRight className={arrow} aria-hidden />
        </button>
      </Show>
    </form>
  );
}

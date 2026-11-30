"use client";

import { useState } from "react";
import { Show, SignInButton } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { ArrowRight, MapPin, Search } from "lucide-react";

type Copy = { nicheLabel: string; cityLabel: string; search: string; niches: string[]; cities: string[] };

/**
 * Popular niches and cities as one index (crawlable text, real links into the
 * search): pick one of each and the search bar below fills in.
 */
export default function NicheBuilder({ copy }: { copy: Copy }) {
  const router = useRouter();
  const [niche, setNiche] = useState(copy.niches[0]);
  const [city, setCity] = useState(copy.cities[0]);

  const target = `/search?${new URLSearchParams({ niche, city })}`;
  const label = copy.search.replace("{niche}", niche.toLowerCase()).replace("{city}", city);

  const chip = (on: boolean) =>
    `whitespace-nowrap rounded-full px-4 py-2 text-[15px] transition-[background-color,color,transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-field-ink ${
      on ? "bg-field-ink text-field shadow-soft" : "bg-field-ink/10 text-field-ink hover:bg-field-ink/20"
    }`;

  const group = (title: string, Icon: typeof Search, items: string[], value: string, set: (v: string) => void, offset: number) => (
    <div>
      <p className="flex items-center gap-2 text-sm text-field-muted">
        <Icon className="h-4 w-4" aria-hidden /> {title}
      </p>
      {/* Phone: a wide block of chips (about three rows) that swipes sideways, bleeding to the screen edge. */}
      <div className="-mx-4 mt-3 snap-x scroll-px-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
      <ul className="flex w-[640px] flex-wrap gap-2 sm:w-auto" role="radiogroup" aria-label={title}>
        {items.map((item, i) => (
          <li
            key={item}
            className="snap-start transition-[opacity,transform] duration-300 ease-out group-data-[inview=false]:translate-y-3 group-data-[inview=false]:opacity-0"
            style={{ transitionDelay: `${offset + i * 25}ms` }}
          >
            <button type="button" role="radio" aria-checked={item === value} onClick={() => set(item)} className={chip(item === value)}>
              {item}
            </button>
          </li>
        ))}
      </ul>
      </div>
    </div>
  );

  const button =
    "group/go inline-flex min-h-14 w-full items-center justify-between gap-3 rounded-[22px] bg-surface py-2 pl-6 pr-2 text-left text-[17px] text-ink shadow-soft-lg transition-transform duration-200 ease-out hover:-translate-y-1 sm:w-auto sm:min-w-[420px]";
  const inner = (
    <>
      <span key={label} className="truncate animate-word-in">{label}</span>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-on-accent">
        <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover/go:translate-x-0.5" aria-hidden />
      </span>
    </>
  );

  return (
    <div className="space-y-8">
      {group(copy.nicheLabel, Search, copy.niches, niche, setNiche, 0)}
      {group(copy.cityLabel, MapPin, copy.cities, city, setCity, 200)}
      <div className="pt-2">
        <Show when="signed-out">
          <SignInButton mode="redirect" forceRedirectUrl={target}>
            <button type="button" className={button}>{inner}</button>
          </SignInButton>
        </Show>
        <Show when="signed-in">
          <button type="button" onClick={() => router.push(target)} className={button}>{inner}</button>
        </Show>
      </div>
    </div>
  );
}

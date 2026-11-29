"use client";

import { useEffect, useRef, useState } from "react";
import { AppWindow, Megaphone, Store, type LucideIcon } from "lucide-react";
import NoteGauge from "@/components/NoteGauge";
import { LeadPhoto } from "./lead-photos";

type Mode = "web" | "marketing" | "any";

export type SellCopy = {
  options: Record<Mode, string>;
  panelTitle: string;
  noWeb: string;
  hasWeb: string;
  reviews: string;
  rating: string;
  open: string;
};

/** Synthetic leads with the public signals Huntly reads. */
const LEADS = [
  { id: "a", name: "Barbería El Rincón", web: false, rating: 4.7, reviews: 112 },
  { id: "b", name: "Clínica Dental Arco", web: true, rating: 3.6, reviews: 18 },
  { id: "c", name: "Taller Hnos. Ruiz", web: false, rating: 4.1, reviews: 9 },
  { id: "d", name: "Gimnasio Norte", web: true, rating: 4.8, reviews: 260 },
  { id: "e", name: "Navaja & Co.", web: false, rating: 3.9, reviews: 240 },
];

/** Note per lead for each kind of seller: the same businesses, ranked for what you sell. */
const NOTES: Record<Mode, Record<string, number>> = {
  web: { a: 10, e: 8, c: 6, b: 2, d: 1 },
  marketing: { b: 9, e: 8, c: 8, a: 5, d: 3 },
  any: { d: 9, e: 8, a: 8, b: 6, c: 5 },
};

const MODES: { key: Mode; Icon: LucideIcon }[] = [
  { key: "web", Icon: AppWindow },
  { key: "marketing", Icon: Megaphone },
  { key: "any", Icon: Store },
];

const ROW = 64;
const AUTO_MS = 3600;

export default function SellDemo({ copy, locale }: { copy: SellCopy; locale: string }) {
  const [mode, setMode] = useState<Mode>("web");
  const [auto, setAuto] = useState(true);
  const [active, setActive] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setAuto(false);
      return;
    }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Cycle through the sellers until the visitor picks one.
  useEffect(() => {
    if (!auto || !active) return;
    const id = window.setTimeout(() => {
      setMode((m) => MODES[(MODES.findIndex((x) => x.key === m) + 1) % MODES.length].key);
    }, AUTO_MS);
    return () => window.clearTimeout(id);
  }, [auto, active, mode]);

  const num = (n: number) => n.toLocaleString(locale, { maximumFractionDigits: 1 });
  const reason = (l: (typeof LEADS)[number]) => {
    if (mode === "web") return l.web ? copy.hasWeb : `${copy.noWeb} · ${num(l.reviews)} ${copy.reviews}`;
    if (mode === "marketing") return `${copy.rating} ${num(l.rating)} · ${num(l.reviews)} ${copy.reviews}`;
    return `${copy.open} · ${num(l.reviews)} ${copy.reviews}`;
  };

  const notes = NOTES[mode];
  const order = [...LEADS].sort((a, b) => notes[b.id] - notes[a.id] || a.name.localeCompare(b.name));

  return (
    <div ref={ref} className="grid items-center gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
      {/* What you sell */}
      <div role="radiogroup" aria-label={Object.values(copy.options).join(" / ")} className="flex flex-col gap-2">
        {MODES.map(({ key, Icon }) => {
          const on = key === mode;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => {
                setAuto(false);
                setMode(key);
              }}
              className={`group/opt relative flex items-center gap-4 overflow-hidden rounded-[22px] px-5 py-4 text-left text-[17px] transition-[background-color,box-shadow,transform,color] duration-200 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                on ? "bg-surface text-ink shadow-soft" : "text-ink-muted hover:translate-x-1 hover:bg-surface/60 hover:text-ink"
              }`}
            >
              <Icon
                aria-hidden
                strokeWidth={1.5}
                className={`h-6 w-6 shrink-0 transition-colors duration-200 ${on ? "text-accent" : "text-ink-faint group-hover/opt:text-ink-muted"}`}
              />
              <span className={on ? "font-medium" : ""}>{copy.options[key]}</span>
              {on && auto && active && (
                <span
                  key={mode}
                  aria-hidden
                  className="absolute inset-x-5 bottom-0 h-[2px] origin-left bg-accent animate-[chat-progress_linear_forwards]"
                  style={{ animationDuration: `${AUTO_MS}ms` }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Same businesses, ranked for that seller */}
      <div className="relative">
        <div aria-hidden className="huntly-grain absolute -right-[100vw] bottom-[-10%] left-[18%] top-[-10%] rounded-l-[40px] bg-field" />
        <div className="relative rounded-[32px] bg-surface p-2 text-ink shadow-soft-lg transition-transform duration-200 ease-out hover:-translate-y-1">
          <p className="px-4 pb-1 pt-4 text-[15px] font-medium">{copy.panelTitle}</p>
          <ol className="relative" style={{ height: LEADS.length * ROW }} aria-live="polite">
            {LEADS.map((l) => {
              const idx = order.findIndex((o) => o.id === l.id);
              return (
                <li
                  key={l.id}
                  className="absolute inset-x-0 flex items-center gap-3 rounded-2xl px-3 transition-[top] duration-300 ease-out sm:px-4"
                  style={{ top: idx * ROW, height: ROW }}
                >
                  <LeadPhoto name={l.name} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{l.name}</span>
                    <span key={mode} className="block truncate text-sm text-ink-muted animate-word-in">
                      {reason(l)}
                    </span>
                  </span>
                  <NoteGauge note={notes[l.id]} size={52} />
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}

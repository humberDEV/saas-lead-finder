"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronsLeftRight, MapPin } from "lucide-react";
import LeadCard, { type LeadCardCopy } from "./LeadCard";

type Copy = {
  beforeLabel: string;
  beforeTime: string;
  afterLabel: string;
  afterTime: string;
  handle: string;
  tabs: string[];
  sheetHead: string[];
  note: string;
  draft: string;
  lead: LeadCardCopy;
};

/** Synthetic example rows. */
const SHEET = [
  ["Barbería El Rincón", "?", "96 3•• •• 67", ""],
  ["Barber Shop Ruzafa", "no", "", "llamar"],
  ["Navaja & Co.", "?", "96 1•• •• 30", "??"],
  ["Peluquería Toni", "", "", ""],
];

/**
 * Drag the divider: left is the messy manual desk (tabs, sheet, sticky note,
 * half-written WhatsApp), right is the same job done in Huntly.
 */
export default function BeforeAfter({ copy }: { copy: Copy }) {
  const [pos, setPos] = useState(50);
  const [hinted, setHinted] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  // One quick nudge when it scrolls into view, so people see it moves.
  useEffect(() => {
    const el = ref.current;
    if (!el || hinted) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      setHinted(true);
      setPos(58);
      window.setTimeout(() => setPos(50), 260);
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [hinted]);

  return (
    <div
      ref={ref}
      className="relative h-[620px] select-none overflow-hidden rounded-[32px] bg-surface-raised shadow-soft-lg sm:h-[600px]"
    >
      {/* BEFORE — the messy desk */}
      <div className="absolute inset-0 text-ink" aria-hidden>
        {/* Browser tab chaos */}
        <div className="absolute left-4 right-4 top-4 flex gap-1 overflow-hidden sm:left-6 sm:top-6">
          {copy.tabs.concat(copy.tabs).map((tab, i) => (
            <span
              key={i}
              className={`flex h-8 min-w-[120px] max-w-[150px] shrink-0 items-center gap-2 rounded-t-lg border border-b-0 border-line px-3 text-xs ${
                i === 2 ? "bg-surface text-ink" : "bg-canvas text-ink-faint"
              }`}
            >
              <span className="h-2 w-2 shrink-0 rounded-full bg-line" />
              <span className="truncate">{tab}</span>
            </span>
          ))}
        </div>

        {/* Map scrap */}
        <div className="absolute left-[6%] top-[22%] h-[190px] w-[min(300px,70%)] -rotate-3 overflow-hidden rounded-xl border border-line bg-surface shadow-float">
          <svg viewBox="0 0 300 190" className="h-full w-full text-line" fill="none" stroke="currentColor">
            <path d="M0 60 C80 50 120 90 300 70" strokeWidth="10" />
            <path d="M90 0 C100 80 70 120 110 190" strokeWidth="8" />
            <path d="M0 140 L300 120" strokeWidth="5" />
            <path d="M210 0 L190 190" strokeWidth="5" />
          </svg>
          {[[22, 30], [55, 55], [70, 25], [40, 72], [82, 66]].map(([x, y], i) => (
            <MapPin key={i} className="absolute h-5 w-5 fill-ink-faint text-surface" style={{ left: `${x}%`, top: `${y}%` }} />
          ))}
        </div>

        {/* Spreadsheet scrap */}
        <div className="absolute bottom-[26%] left-[4%] w-[min(360px,80%)] rotate-2 overflow-hidden rounded-lg border border-line bg-surface text-[12px] shadow-float">
          <div className="grid grid-cols-[1.6fr_0.6fr_1fr_0.7fr] border-b border-line bg-canvas text-ink-faint">
            {copy.sheetHead.map((h) => (
              <span key={h} className="border-r border-line px-2 py-1.5 last:border-r-0">{h}</span>
            ))}
          </div>
          {SHEET.map((row, r) => (
            <div key={r} className="grid grid-cols-[1.6fr_0.6fr_1fr_0.7fr] border-b border-line last:border-b-0">
              {row.map((c, k) => (
                <span key={k} className="truncate border-r border-line px-2 py-1.5 text-ink-muted last:border-r-0">{c || " "}</span>
              ))}
            </div>
          ))}
        </div>

        {/* Sticky note */}
        <div className="absolute right-[8%] top-[24%] hidden w-[170px] rotate-6 rounded-sm bg-surface p-4 text-sm leading-snug text-ink-muted shadow-float sm:block lg:right-[54%]">
          {copy.note}
        </div>

        {/* Half-written message */}
        <div className="absolute bottom-[44%] right-[6%] hidden max-w-[260px] -rotate-2 rounded-2xl rounded-br-sm bg-surface p-3 text-sm text-ink-muted shadow-float md:block lg:right-[52%]">
          {copy.draft}
          <span className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 animate-pulse bg-ink" />
        </div>

        <div className="absolute bottom-5 left-5 sm:bottom-6 sm:left-6">
          <p className="text-sm text-ink-muted">{copy.beforeLabel}</p>
          <p className="font-display text-3xl font-medium tracking-[-0.02em] text-ink sm:text-4xl">{copy.beforeTime}</p>
        </div>
      </div>

      {/* AFTER — Huntly, revealed from the right */}
      <div
        className="huntly-grain absolute inset-0 bg-field text-field-ink"
        style={{ clipPath: `inset(0 0 0 ${pos}%)`, transition: dragging ? "none" : "clip-path 240ms cubic-bezier(0.22,1,0.36,1)" }}
      >
        <div className="absolute right-4 top-6 w-[min(400px,calc(100%-2rem))] sm:right-8 sm:top-8">
          <LeadCard copy={copy.lead} />
        </div>
        <div className="absolute bottom-5 right-5 text-right sm:bottom-6 sm:right-8">
          <p className="text-sm text-field-muted">{copy.afterLabel}</p>
          <p className="font-display text-3xl font-medium tracking-[-0.02em] sm:text-4xl">{copy.afterTime}</p>
        </div>
      </div>

      {/* Divider + handle (keyboard: arrow keys via the range input) */}
      <div
        className="pointer-events-none absolute inset-y-0 w-px bg-field-ink/80"
        style={{ left: `${pos}%`, transition: dragging ? "none" : "left 240ms cubic-bezier(0.22,1,0.36,1)" }}
      >
        <span className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-surface text-ink shadow-soft-lg">
          <ChevronsLeftRight className="h-5 w-5" aria-hidden />
        </span>
      </div>
      <input
        type="range"
        min={8}
        max={92}
        value={Math.round(pos)}
        onChange={(e) => setPos(Number(e.target.value))}
        onPointerDown={() => setDragging(true)}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        style={{ touchAction: "pan-y" }}
        aria-label={copy.handle}
        className="peer absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
      <span className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-full bg-surface px-3 py-1 text-xs text-ink-muted opacity-0 shadow-float transition-opacity duration-200 peer-focus-visible:opacity-100">
        {copy.handle}
      </span>
    </div>
  );
}

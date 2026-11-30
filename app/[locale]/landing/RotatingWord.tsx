"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * Cycles through niche words in the H1. The slot animates to the exact width
 * of the current word, so there is never a gap. The first word is
 * server-rendered (crawlers and no-JS read the plain headline).
 * Honors prefers-reduced-motion by never cycling.
 */
export default function RotatingWord({ words, interval = 2000, className = "text-field-muted" }: { words: string[]; interval?: number; className?: string }) {
  const [i, setI] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [widths, setWidths] = useState<number[]>([]);
  const measure = useRef<(HTMLSpanElement | null)[]>([]);

  // Measure every word once (and again after fonts load or the viewport changes).
  const sync = useCallback(() => {
    setWidths(measure.current.map((el) => el?.offsetWidth ?? 0));
  }, []);

  useLayoutEffect(sync, [sync]);

  useEffect(() => {
    window.addEventListener("resize", sync);
    document.fonts?.ready.then(sync);
    return () => window.removeEventListener("resize", sync);
  }, [sync]);

  useEffect(() => {
    if (words.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let clear: number | undefined;
    const id = window.setInterval(() => {
      setI((v) => {
        setPrev(v);
        return (v + 1) % words.length;
      });
      window.clearTimeout(clear);
      clear = window.setTimeout(() => setPrev(null), 200);
    }, interval);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(clear);
    };
  }, [words.length, interval]);

  return (
    <span
      className="relative inline-block whitespace-nowrap align-bottom transition-[width] duration-200 ease-out"
      style={widths[i] ? { width: widths[i] } : undefined}
    >
      {prev !== null && (
        <span key={`out-${prev}`} aria-hidden className={`absolute left-0 top-0 animate-word-out ${className}`}>
          {words[prev]}
        </span>
      )}
      {/* Letters blur in one after another (no animation on the first, server-rendered word) */}
      <span key={i} className={`inline-block ${className}`}>
        <Letters word={words[i]} animate={!(prev === null && i === 0)} />
      </span>
      {/* Hidden measuring copies */}
      <span aria-hidden className="pointer-events-none invisible absolute left-0 top-0">
        {words.map((w, idx) => (
          <span
            key={w}
            ref={(el) => {
              measure.current[idx] = el;
            }}
            className="absolute left-0 top-0 whitespace-nowrap"
          >
            <Letters word={w} animate={false} />
          </span>
        ))}
      </span>
    </span>
  );
}

/** Split into inline-block letters; measured the same way it renders, so the slot width matches exactly. */
function Letters({ word, animate }: { word: string; animate: boolean }) {
  return (
    <>
      {Array.from(word).map((ch, k) => (
        <span
          key={k}
          className={`inline-block ${animate ? "animate-letter-in" : ""}`}
          style={animate ? { animationDelay: `${k * 12}ms` } : undefined}
        >
          {ch}
        </span>
      ))}
    </>
  );
}

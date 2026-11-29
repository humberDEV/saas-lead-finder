"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

const KEY = "huntly-theme";

/** Flips light/dark and remembers it. Without a saved choice the page follows the system. */
export default function ThemeToggle({
  labels,
  className = "",
}: {
  labels: { toDark: string; toLight: string };
  className?: string;
}) {
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const resolve = () =>
      setDark(root.classList.contains("dark") || (!root.classList.contains("light") && mq.matches));
    resolve();
    mq.addEventListener("change", resolve);
    return () => mq.removeEventListener("change", resolve);
  }, []);

  const flip = () => {
    const next = dark ? "light" : "dark";
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(next);
    try {
      localStorage.setItem(KEY, next);
    } catch {}
    setDark(!dark);
  };

  const label = dark ? labels.toLight : labels.toDark;
  return (
    <button
      type="button"
      onClick={flip}
      aria-label={label}
      title={label}
      className={`relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${className}`}
    >
      {/* Icons swap with a quick turn; invisible until the theme is known to avoid a wrong flash. */}
      <Sun
        aria-hidden
        className={`absolute h-[18px] w-[18px] transition-[opacity,transform] duration-200 ease-out ${
          dark === false ? "rotate-0 opacity-100" : "-rotate-90 opacity-0"
        }`}
      />
      <Moon
        aria-hidden
        className={`absolute h-[18px] w-[18px] transition-[opacity,transform] duration-200 ease-out ${
          dark === true ? "rotate-0 opacity-100" : "rotate-90 opacity-0"
        }`}
      />
    </button>
  );
}

import type { NoteTone } from "@/lib/score";

/** Solid chip colours for 0–10 notes (landing tokens). */
export const NOTE_TONE_CLASS: Record<NoteTone, string> = {
  great: "bg-success text-white dark:text-canvas",
  good: "bg-warning text-white dark:text-canvas",
  fair: "bg-caution text-white dark:text-canvas",
  poor: "bg-danger text-white dark:text-canvas",
};

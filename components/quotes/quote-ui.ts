import { btn } from "@/components/app/buttons";

export const quotePrimary = btn("primary");
export const quoteSecondary = btn("secondary");
export const quoteInput = "block min-h-12 w-full min-w-0 rounded-[12px] border border-line bg-canvas px-3 py-2 text-base text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";
export const quoteLink = "text-accent-ink underline underline-offset-4 hover:text-ink";
export const quoteHeading = "font-display text-[clamp(30px,3.4vw,42px)] font-medium leading-[1.08] tracking-[-0.025em] text-ink";

export async function quoteRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init });
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) throw new Error(result?.error ?? "failed");
  return result as T;
}

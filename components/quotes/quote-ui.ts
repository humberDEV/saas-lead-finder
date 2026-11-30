export const quoteButton = "inline-flex min-h-12 items-center justify-center gap-2 rounded-[14px] px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50";
export const quotePrimary = `${quoteButton} bg-accent text-on-accent hover:bg-accent-hover`;
export const quoteSecondary = `${quoteButton} bg-surface-raised text-ink hover:bg-line`;
export const quoteInput = "block min-h-12 w-full min-w-0 rounded-[12px] border border-line bg-canvas px-3 py-2 text-base text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent";
export const quoteLink = "text-accent-ink underline underline-offset-4 hover:text-ink";
export const quoteHeading = "font-display text-[clamp(30px,3.4vw,42px)] font-medium leading-[1.08] tracking-[-0.025em] text-ink";

export async function quoteRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init });
  const result = await response.json().catch(() => null);
  if (!response.ok || result === null) throw new Error(result?.error ?? "failed");
  return result as T;
}

/**
 * The app's buttons. One shape (pill), three kinds, three sizes.
 * - primary: the one main action of a block (accent).
 * - secondary: other actions (raised surface).
 * - ghost: tools and minor actions (text only, surface on hover).
 * Sizes: lg 48px (page or empty-state action) · md 44px (default) · sm 36px (inside rows).
 */
const base = "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-50";
const sizes = { lg: "h-12 px-6 text-[15px]", md: "h-11 px-5 text-sm", sm: "h-9 px-4 text-sm" } as const;
const kinds = {
  primary: "bg-accent text-on-accent hover:bg-accent-hover",
  secondary: "bg-surface-raised text-ink hover:bg-line",
  ghost: "text-ink-muted hover:bg-surface-raised hover:text-ink",
} as const;

export function btn(kind: keyof typeof kinds = "primary", size: keyof typeof sizes = "md") {
  return `${base} ${sizes[size]} ${kinds[kind]}`;
}

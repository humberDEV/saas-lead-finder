import type { ReactNode, Ref } from "react";

/**
 * Shared layout for every app section, so all of them have the same width,
 * margins, title and spacing between blocks.
 *
 * Spacing scale: page top 40px · title → content 32px · between sections 48px ·
 * section title → its content 16px · between rows 8px · panel padding 24–32px.
 */
export const appPanel = "rounded-[28px] bg-surface ring-1 ring-line/70";
export const appRow = "rounded-[20px] bg-surface ring-1 ring-line/50 transition-colors duration-150 hover:bg-surface-raised";

export function AppPage({ title, subtitle, actions, width = "default", scrollRef, before, children }: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** "wide" only for boards that need the room (Clientes, editor). */
  width?: "default" | "wide";
  /** The scrolling element, for pages that scroll to a block. */
  scrollRef?: Ref<HTMLDivElement>;
  /** Shown above the title (e.g. a one-off notice). */
  before?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div ref={scrollRef} className="h-full overflow-y-auto">
      <main className={`mx-auto w-full ${width === "wide" ? "max-w-[1480px]" : "max-w-[1200px]"} px-4 pb-24 pt-8 sm:px-6 lg:px-10 lg:pt-10`}>
        {before}
        <header className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <h1 className="font-display text-[clamp(30px,3.4vw,42px)] font-medium leading-[1.08] tracking-[-0.025em] text-ink">{title}</h1>
            {subtitle && <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-muted">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
        <div className="space-y-12">{children}</div>
      </main>
    </div>
  );
}

export function AppSection({ title, hint, action, children, labelledBy }: {
  title?: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  labelledBy?: string;
}) {
  return (
    <section aria-labelledby={title ? labelledBy : undefined}>
      {title && (
        <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
          <div className="min-w-0">
            <h2 id={labelledBy} className="text-lg font-medium text-ink">{title}</h2>
            {hint && <p className="mt-0.5 text-sm text-ink-muted">{hint}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

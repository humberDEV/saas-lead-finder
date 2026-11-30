import type { ReactNode } from "react";

/**
 * Empty section: a faded sketch of what the section looks like once it has data,
 * then one title, one line and one action. The sketch is decorative (no real data).
 */
export function EmptyState({ preview = "leads", title, body, action, bare = false }: {
  preview?: "leads" | "quotes";
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  /** Inside an existing card: no background of its own, smaller sketch. */
  bare?: boolean;
}) {
  const rows = bare ? [0.8, 0.35] : [1, 0.55, 0.25];
  return (
    <div className={bare ? "py-4 text-center" : "rounded-[28px] bg-surface px-6 pb-10 pt-8 text-center sm:px-10"}>
      <div aria-hidden className={`mx-auto max-w-md space-y-2 text-left ${bare ? "mb-5" : "mb-8"}`}>
        {rows.map((opacity, index) => (
          <div key={index} style={{ opacity }}>
          <div style={{ animationDelay: `${index * 70}ms` }}
            className="flex items-center gap-3 rounded-[18px] bg-canvas px-4 py-3 motion-safe:animate-[fade-up_260ms_ease-out_both]">
            {preview === "leads" ? (
              <>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm tabular-nums ${index === 0 ? "bg-success-soft text-success" : "bg-surface-raised text-ink-muted"}`}>
                  {index === 0 ? "10" : index === 1 ? "9" : "7"}
                </span>
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="block h-2.5 w-2/3 rounded-full bg-surface-raised" />
                  <span className="block h-2 w-1/3 rounded-full bg-surface-raised/70" />
                </span>
                <span className="h-8 w-16 shrink-0 rounded-full bg-accent/25" />
              </>
            ) : (
              <>
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="block h-2.5 w-1/2 rounded-full bg-surface-raised" />
                  <span className="block h-2 w-1/4 rounded-full bg-surface-raised/70" />
                </span>
                <span className="h-2.5 w-14 shrink-0 rounded-full bg-surface-raised" />
                <span className={`h-6 w-20 shrink-0 rounded-full ${index === 0 ? "bg-success-soft" : "bg-accent/20"}`} />
              </>
            )}
          </div>
          </div>
        ))}
      </div>
      {bare ? <p className="text-[15px] text-ink">{title}</p> : <h2 className="font-display text-xl font-medium text-ink">{title}</h2>}
      {body && <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-ink-muted">{body}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

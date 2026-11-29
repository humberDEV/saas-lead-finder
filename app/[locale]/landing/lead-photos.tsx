/** Example photos for the synthetic leads (Unsplash, see public/landing/leads/CREDITS.md). */
const SLUGS = new Set([
  "barberia-el-rincon",
  "barber-shop-ruzafa",
  "navaja-co",
  "peluqueria-toni",
  "clinica-dental-arco",
  "sonrisa-retiro",
  "dentalia-chamberi",
  "taller-hnos-ruiz",
  "gimnasio-norte",
]);

const slug = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Round photo of a local business; falls back to its initial. Decorative: the name sits beside it. */
export function LeadPhoto({ name, size = 40, className = "" }: { name: string; size?: number; className?: string }) {
  const s = slug(name);
  const style = { width: size, height: size };
  if (!SLUGS.has(s)) {
    return (
      <span
        aria-hidden
        style={style}
        className={`flex shrink-0 items-center justify-center rounded-full bg-surface-raised text-sm text-ink-muted ${className}`}
      >
        {name.charAt(0)}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- tiny static thumbnails, already sized webp
    <img
      src={`/landing/leads/${s}.webp`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      style={style}
      className={`shrink-0 rounded-full bg-surface-raised object-cover ${className}`}
    />
  );
}

/** Assistant marks. OpenAI's is monochrome, so it is drawn as a mask in the current text colour. */
export function AssistantLogo({ name, size = 16 }: { name: string; size?: number }) {
  if (/claude/i.test(name)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/landing/claude-color.svg" alt="" width={size} height={size} className="shrink-0" />;
  }
  return (
    <span
      aria-hidden
      className="inline-block shrink-0 bg-current"
      style={{
        width: size,
        height: size,
        WebkitMask: "url(/landing/openai.svg) center / contain no-repeat",
        mask: "url(/landing/openai.svg) center / contain no-repeat",
      }}
    />
  );
}

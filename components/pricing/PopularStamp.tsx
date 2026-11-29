/**
 * A round stamp with its label running around the edge, slowly turning.
 * Sits on the corner of the most chosen plan. Static under reduced motion.
 */
export default function PopularStamp({ label, size = 96, className = "" }: { label: string; size?: number; className?: string }) {
  // Repeat the label so it fills the circle: "El más elegido · El más elegido · "
  const text = `${label} · ${label} · `;
  return (
    <span
      aria-hidden
      className={`pointer-events-none relative inline-flex select-none items-center justify-center rounded-full bg-field-accent text-field shadow-float ${className}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" className="absolute h-full w-full animate-[huntly-spin_16s_linear_infinite] motion-reduce:animate-none">
        <defs>
          <path id="huntly-stamp-circle" d="M50,50 m-37,0 a37,37 0 1,1 74,0 a37,37 0 1,1 -74,0" />
        </defs>
        <text className="fill-current" style={{ fontSize: 10.5, letterSpacing: "0.06em", fontWeight: 500 }}>
          <textPath href="#huntly-stamp-circle" startOffset="0" textLength="230" lengthAdjust="spacing">{text}</textPath>
        </text>
      </svg>
      <svg viewBox="0 0 24 24" className="relative h-[30%] w-[30%] transition-transform duration-200 group-hover/card:rotate-12" fill="currentColor">
        <path d="M12 2.5l2.47 6.18 6.53.37-5.06 4.15 1.69 6.3L12 15.9l-5.63 3.6 1.69-6.3L3 9.05l6.53-.37L12 2.5z" />
      </svg>
    </span>
  );
}

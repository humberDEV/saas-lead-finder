/**
 * Diagonal cut where two colour fields meet. Paint it with the colour of the
 * neighbouring section via a text-* class (it fills with currentColor).
 */
export default function SectionEdge({
  side,
  direction = "left",
  className = "",
}: {
  side: "top" | "bottom";
  direction?: "left" | "right";
  className?: string;
}) {
  // A shallow wedge: tall on one side, zero on the other.
  const points =
    side === "bottom"
      ? direction === "left"
        ? "0,100 100,100 100,0"
        : "0,0 0,100 100,100"
      : direction === "left"
        ? "0,0 100,0 0,100"
        : "0,0 100,0 100,100";

  return (
    <svg
      aria-hidden
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className={`pointer-events-none absolute inset-x-0 h-[clamp(48px,7vw,110px)] w-full fill-current ${
        side === "bottom" ? "bottom-[-1px]" : "top-[-1px]"
      } ${className}`}
    >
      <polygon points={points} />
    </svg>
  );
}

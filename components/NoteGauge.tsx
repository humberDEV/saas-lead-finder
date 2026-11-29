import { noteTone, type NoteTone } from "@/lib/score";

/** Stroke colour per tone (discrete steps, never a gradient). */
const STROKE: Record<NoteTone, string> = {
  great: "text-success",
  good: "text-warning",
  fair: "text-caution",
  poor: "text-danger",
};

const SEGMENTS = 20; // two per note point
const CX = 50;
const CY = 50;
const R_OUT = 46;
const R_IN = 34;

/**
 * A 0–10 note as a segmented half-dial: segments light up from the left in the
 * colour of the note's band, with the number in the middle.
 * Changing `note` refills the dial segment by segment.
 */
export default function NoteGauge({
  note,
  size = 56,
  label = "Nota",
  className = "",
}: {
  note: number;
  size?: number;
  label?: string;
  className?: string;
}) {
  const lit = Math.round(Math.max(0, Math.min(10, note)) * 2);
  // Small dials get fewer, chunkier segments so they stay crisp.
  const count = size < 48 ? 12 : SEGMENTS;
  const litCount = Math.round((lit / SEGMENTS) * count);
  const tone = noteTone(note);

  return (
    <span
      role="img"
      aria-label={`${label} ${note}/10`}
      className={`relative inline-flex shrink-0 justify-center ${className}`}
      style={{ width: size, height: size * 0.62 }}
    >
      <svg viewBox="0 0 100 58" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        {Array.from({ length: count }, (_, i) => {
          // Spread segments over 180° → 0°, leaving a small gap at each end.
          const a = Math.PI - (Math.PI * (i + 0.5)) / count;
          const cos = Math.cos(a);
          const sin = Math.sin(a);
          const on = i < litCount;
          return (
            <line
              key={i}
              x1={CX + cos * R_IN}
              y1={CY - sin * R_IN}
              x2={CX + cos * R_OUT}
              y2={CY - sin * R_OUT}
              stroke="currentColor"
              strokeWidth={count === SEGMENTS ? 6.5 : 9}
              strokeLinecap="round"
              className={`transition-colors duration-200 ease-out ${on ? STROKE[tone] : "text-line"}`}
              style={{ transitionDelay: `${i * 12}ms` }}
            />
          );
        })}
      </svg>
      <span
        className="absolute bottom-0 font-medium leading-none tabular-nums text-ink"
        style={{ fontSize: Math.max(12, size * 0.3) }}
      >
        {note}
      </span>
    </span>
  );
}

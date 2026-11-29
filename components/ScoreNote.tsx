import { noteTone, toNote, type NoteTone } from "@/lib/score";

const TONE: Record<NoteTone, string> = {
  great: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  good: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  fair: "bg-orange-500/15 text-orange-300 border-orange-500/30",
  poor: "bg-red-500/15 text-red-300 border-red-500/30",
};

/** 0–10 opportunity note with its colour, optionally followed by the label. */
export default function ScoreNote({ score, label, className = "" }: { score: number; label?: string | null; className?: string }) {
  const note = toNote(score);
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded border px-1.5 py-0.5 text-[11px] font-medium ${TONE[noteTone(note)]} ${className}`}
      title={label ?? undefined}
    >
      <span className="tabular-nums text-[12px]">{note}</span>
      {label ? <span className="opacity-90">{label}</span> : null}
    </span>
  );
}

import { MessageCircle, MessageSquare, Star } from "lucide-react";
import NoteGauge from "@/components/NoteGauge";
import { LeadPhoto } from "./lead-photos";

export type LeadCardCopy = {
  leadName: string;
  leadMeta: string;
  leadScoreLabel: string;
  leadNoWeb: string;
  leadWhatsapp: string;
  noteLabel: string;
};

/**
 * A lead, Apple-quiet: name with its note as a badge, one line of context,
 * two small stats and a single soft action. Synthetic example data.
 */
export default function LeadCard({ copy, note = 10, className = "" }: { copy: LeadCardCopy; note?: number; className?: string }) {
  return (
    <article className={`rounded-[28px] bg-surface p-6 text-ink shadow-soft ${className}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <LeadPhoto name={copy.leadName} size={44} />
          <h3 className="min-w-0 truncate text-[21px] font-medium leading-tight tracking-[-0.01em]">{copy.leadName}</h3>
        </div>
        <NoteGauge note={note} size={60} label={`${copy.noteLabel} · ${copy.leadScoreLabel} ·`} />
      </div>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
        {copy.leadMeta}. {copy.leadNoWeb}, {copy.leadScoreLabel.toLowerCase()}.
      </p>
      <div className="mt-6 flex items-center gap-5 text-[15px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <Star className="h-4 w-4" strokeWidth={1.75} aria-hidden /> 3,9
        </span>
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          <MessageSquare className="h-4 w-4" strokeWidth={1.75} aria-hidden /> 112
        </span>
        <span className="ml-auto inline-flex h-11 items-center gap-2 rounded-full bg-surface-raised px-5 text-[15px] font-medium text-ink transition-colors duration-150 hover:bg-line">
          <MessageCircle className="h-4 w-4" strokeWidth={1.75} aria-hidden />
          {copy.leadWhatsapp}
        </span>
      </div>
    </article>
  );
}

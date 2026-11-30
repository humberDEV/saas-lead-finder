"use client";

import { AppToast } from "@/components/ui/AppToast";

export type SearchFeedback =
  | { kind: "found"; count: number; total?: number }
  | { kind: "empty" }
  | { kind: "weak"; prime: number; total: number };

interface Props {
  feedback: SearchFeedback | null;
  onDismiss: () => void;
  foundTitle: string;
  foundSub: string;
  emptyTitle: string;
  emptySub: string;
  weakTitle: string;
  weakSub: string;
  dismissLabel?: string;
}

export function SearchFeedbackToast({ feedback, onDismiss, foundTitle, foundSub, emptyTitle, emptySub, weakTitle, weakSub, dismissLabel }: Props) {
  const content = feedback?.kind === "found" ? { variant: "success" as const, title: foundTitle, subtitle: foundSub }
    : feedback?.kind === "weak" ? { variant: "info" as const, title: weakTitle, subtitle: weakSub }
    : { variant: "warning" as const, title: emptyTitle, subtitle: emptySub };
  return <AppToast toast={feedback ? content : null} onDismiss={onDismiss} dismissLabel={dismissLabel} />;
}

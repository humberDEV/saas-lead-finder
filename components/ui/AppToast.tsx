"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

export type AppToastVariant = "success" | "info" | "warning";
export type AppToastPayload = { variant: AppToastVariant; title: string; subtitle?: string };
interface AppToastProps {
  toast: AppToastPayload | null;
  onDismiss: () => void;
  dismissLabel?: string;
  durationMs?: number;
}

const icons = { success: CheckCircle2, info: Info, warning: AlertCircle };
const tones = { success: "text-success", info: "text-accent-ink", warning: "text-warning" };

export function AppToast({ toast, onDismiss, dismissLabel = "Cerrar" }: AppToastProps) {
  const [mounted, setMounted] = useState(false);
  const reduceMotion = useReducedMotion();
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;
  const Icon = icons[toast?.variant ?? "info"];
  return createPortal(<AnimatePresence>{toast && <motion.div key={toast.title} role="status" aria-live="polite"
    initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={{ duration: 0.18 }}
    className="huntly-portal pointer-events-auto fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] z-[200] mx-auto flex max-w-md items-start gap-3 rounded-[24px] bg-surface-raised p-4 text-ink shadow-float md:bottom-6">
    <Icon size={20} className={`mt-1 shrink-0 ${tones[toast.variant]}`} aria-hidden />
    <div className="min-w-0 flex-1"><p className="text-sm font-medium">{toast.title}</p>{toast.subtitle && <p className="mt-1 text-sm leading-relaxed text-ink-muted">{toast.subtitle}</p>}</div>
    <button type="button" aria-label={dismissLabel} onClick={onDismiss} className="-mr-1 -mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-line hover:text-ink"><X size={17} aria-hidden /></button>
  </motion.div>}</AnimatePresence>, document.body);
}

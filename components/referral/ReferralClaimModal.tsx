"use client";

import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Gift, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { ReferralClaimForm } from "./ReferralClaimForm";

type ReferralClaimModalProps = {
  open: boolean;
  onClose: () => void;
  onClaimed: () => void;
};

export function ReferralClaimModal({ open, onClose, onClaimed }: ReferralClaimModalProps) {
  const t = useTranslations("referral.claim");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="huntly-portal relative w-full max-w-md overflow-hidden rounded-[28px] bg-surface shadow-float"
            role="dialog"
            aria-modal="true"
            aria-labelledby="referral-claim-title"
          >
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors duration-150 hover:bg-surface-raised hover:text-ink"
              aria-label={t("skip")}
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-6 pt-8">
              <div className="flex flex-col items-center text-center mb-6">
                <Gift className="mb-4 h-7 w-7 text-accent-ink" strokeWidth={1.75} aria-hidden />
                <h2 id="referral-claim-title" className="font-display text-xl font-medium text-ink">
                  {t("title")}
                </h2>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink-muted">{t("desc")}</p>
              </div>

              <ReferralClaimForm
                onSuccess={() => {
                  onClaimed();
                }}
              />

              <button
                type="button"
                onClick={onClose}
                className="mt-3 min-h-11 w-full text-sm text-ink-muted transition-colors duration-150 hover:text-ink"
              >
                {t("skip")}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

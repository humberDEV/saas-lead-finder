"use client";

import { useEffect } from "react";
import { CrmLeadDetail, type LeadPatch } from "./CrmLeadDetail";
import type { Lead, MessageTemplate } from "./crm-constants";

/** The lead file as a side sheet over any screen. Esc or the backdrop closes it. */
export function LeadDrawer({
  lead, proCrm, currency, templates, onClose, onPatch, onDelete, onManageTemplates, onActivityLogged, closeLabel,
}: {
  lead: Lead | null;
  proCrm: boolean;
  currency: string;
  templates: MessageTemplate[];
  onClose: () => void;
  onPatch: (id: string, patch: LeadPatch) => Promise<string | null>;
  onDelete: (id: string) => void;
  onManageTemplates: () => void;
  onActivityLogged: (leadId: string, at: string) => void;
  closeLabel: string;
}) {
  useEffect(() => {
    if (!lead) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lead, onClose]);

  if (!lead) return null;
  return (
    <div className="fixed inset-0 z-50">
      <button type="button" aria-label={closeLabel} onClick={onClose} className="absolute inset-0 bg-black/55" />
      <div role="dialog" aria-modal="true" aria-label={lead.name} className="absolute inset-y-0 right-0 w-full max-w-[460px] animate-[huntly-sheet-in_240ms_cubic-bezier(0.22,1,0.36,1)] shadow-float">
        <CrmLeadDetail
          key={lead.id}
          lead={lead}
          proCrm={proCrm}
          currency={currency}
          templates={templates}
          onClose={onClose}
          onPatch={onPatch}
          onDelete={(id) => { onDelete(id); onClose(); }}
          onManageTemplates={onManageTemplates}
          onActivityLogged={onActivityLogged}
        />
      </div>
    </div>
  );
}

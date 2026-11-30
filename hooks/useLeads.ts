"use client";

import { createContext, createElement, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useSidebar } from "@/app/[locale]/(app)/SidebarContext";
import { normalizeStatus, type Lead, type MessageTemplate } from "@/components/crm/crm-constants";
import type { LeadPatch } from "@/components/crm/CrmLeadDetail";

/**
 * Saved leads + Pro templates, with optimistic patches. Shared by Hoy, Leads and Pipeline.
 * `patchLead` resolves to an error code ("lead_cap", "pro_required"…) or null.
 */
function useLeadState() {
  const { limits } = useSidebar();
  const proCrm = Boolean(limits?.proCrm);
  const ready = limits !== null;
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);

  const [version, setVersion] = useState(0);
  useEffect(() => {
    const invalidate = () => setVersion((value) => value + 1);
    window.addEventListener("huntly:leads", invalidate);
    return () => window.removeEventListener("huntly:leads", invalidate);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    fetch("/api/leads", { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error("load_failed"); return response.json(); })
      .then((data) => {
        if (!Array.isArray(data)) throw new Error("invalid_data");
        setLeads(data.map((lead: Lead) => ({ ...lead, status: normalizeStatus(lead.status) })));
        setError(false);
      })
      .catch((reason) => { if (reason.name !== "AbortError") setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [ready, version]);

  useEffect(() => {
    if (!proCrm) return;
    fetch("/api/templates").then((r) => (r.ok ? r.json() : [])).then((data) => Array.isArray(data) && setTemplates(data)).catch(() => {});
  }, [proCrm]);

  const patchLead = useCallback(async (id: string, patch: LeadPatch): Promise<string | null> => {
    let previous: Lead | undefined;
    setLeads((current) => current.map((lead) => {
      if (lead.id !== id) return lead;
      previous = lead;
      return { ...lead, ...patch };
    }));
    const restore = () => setLeads((current) => current.map((lead) => (lead.id === id && previous ? previous : lead)));
    try {
      const response = await fetch("/api/leads", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: id, ...patch }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        restore();
        return typeof data.error === "string" ? data.error : "failed";
      }
      setLeads((current) => current.map((lead) => (lead.id === id ? { ...lead, ...data, status: normalizeStatus(data.status ?? lead.status) } : lead)));
      if (patch.status) window.dispatchEvent(new Event("huntly:streak"));
      return null;
    } catch {
      restore();
      return "failed";
    }
  }, []);

  // Calls / WhatsApp opened anywhere update the lead's "last attempt" here too.
  useEffect(() => {
    const onTouch = (event: Event) => {
      const { leadId, at } = (event as CustomEvent<{ leadId: string; at: string }>).detail ?? {};
      if (leadId) setLeads((current) => current.map((lead) => (lead.id === leadId ? { ...lead, lastActivityAt: at } : lead)));
    };
    window.addEventListener("huntly:touch", onTouch);
    return () => window.removeEventListener("huntly:touch", onTouch);
  }, []);

  const markActivity = useCallback((leadId: string, at: string) => {
    setLeads((current) => current.map((lead) => (lead.id === leadId ? { ...lead, lastActivityAt: at } : lead)));
    window.dispatchEvent(new Event("huntly:streak"));
  }, []);

  const deleteLead = useCallback((id: string) => {
    setLeads((current) => current.filter((lead) => lead.id !== id));
    fetch("/api/leads", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ leadId: id }) }).catch(() => {});
  }, []);

  return { leads, setLeads, loading: loading || !ready, error, templates, setTemplates, patchLead, markActivity, deleteLead, proCrm };
}

const LeadsContext = createContext<ReturnType<typeof useLeadState> | null>(null);

/** Keeps loaded CRM data and optimistic edits alive while navigating app sections. */
export function LeadsProvider({ children }: { children: ReactNode }) {
  return createElement(LeadsContext.Provider, { value: useLeadState() }, children);
}

export function useLeads() {
  const context = useContext(LeadsContext);
  if (!context) throw new Error("useLeads requires LeadsProvider");
  return context;
}

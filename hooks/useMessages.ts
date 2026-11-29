"use client";

import { useCallback, useMemo } from "react";
import { useLocale } from "next-intl";
import { useUser } from "@clerk/nextjs";
import { useSidebar } from "@/app/[locale]/(app)/SidebarContext";
import { buildCallScript, buildMessages, type LeadLike } from "@/lib/messages/library";

/** Messages and call scripts for a lead, in the user's tone and name. */
export function useMessages() {
  const locale = useLocale();
  const { user } = useUser();
  const { messagePrefs } = useSidebar();
  const prefs = useMemo(() => ({ ...messagePrefs, sender: messagePrefs.sender || user?.firstName || null }), [messagePrefs, user?.firstName]);
  const lang = locale === "en" ? "en" : "es";
  const messagesFor = useCallback((lead: LeadLike) => buildMessages(lead, prefs, lang), [prefs, lang]);
  const scriptFor = useCallback((lead: LeadLike) => buildCallScript(lead, prefs, lang), [prefs, lang]);
  /** The WhatsApp to send now: a follow-up once you've already tried. */
  const whatsappFor = useCallback((lead: LeadLike & { status?: string; lastActivityAt?: string | null }) => {
    const m = buildMessages(lead, prefs, lang);
    return lead.status === "CONTACTADO" || lead.lastActivityAt ? m.whatsappFollowUp : m.whatsappFirst;
  }, [prefs, lang]);
  return { messagesFor, scriptFor, whatsappFor, prefs };
}

"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { DEFAULT_PREFS, type MessagePrefs } from "@/lib/messages/library";


export type PlanLimitsState = {
  plan: string;
  searches: number;
  activeLeads: number;
  proCrm: boolean;
  legacy: boolean;
  trialing?: boolean;
};

export type TrialState = { endsAt: string | null; eligible: boolean };

interface SidebarContextType {
  credits: number | null;
  bonusTokens: number;
  plan: string;
  limits: PlanLimitsState | null;
  /** ISO currency for deal values, from the visitor's country. */
  currency: string;
  trial: TrialState;
  emailDigest: boolean;
  setEmailDigest: (on: boolean) => void;
  messagePrefs: MessagePrefs;
  setMessagePrefs: (prefs: MessagePrefs) => void;
  refreshCredits: () => void;
  historyVersion: number;
  newSearchVersion: number;
  decrementCredits: () => void;
  refreshHistory: () => void;
  triggerNewSearch: () => void;
  pendingHistoryId: string | null;
  setPendingHistoryId: (id: string | null) => void;
}

const SidebarContext = createContext<SidebarContextType>({
  credits: null,
  bonusTokens: 0,
  plan: "free",
  limits: null,
  currency: "EUR",
  trial: { endsAt: null, eligible: true },
  emailDigest: true,
  setEmailDigest: () => {},
  messagePrefs: DEFAULT_PREFS,
  setMessagePrefs: () => {},
  refreshCredits: () => {},
  historyVersion: 0,
  newSearchVersion: 0,
  decrementCredits: () => {},
  refreshHistory: () => {},
  triggerNewSearch: () => {},
  pendingHistoryId: null,
  setPendingHistoryId: () => {},
});

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const [credits, setCredits] = useState<number | null>(null);
  const [bonusTokens, setBonusTokens] = useState(0);
  const [plan, setPlan] = useState("free");
  const [historyVersion, setHistoryVersion] = useState(0);
  const [newSearchVersion, setNewSearchVersion] = useState(0);
  const [pendingHistoryId, setPendingHistoryId] = useState<string | null>(null);
  const [limits, setLimits] = useState<PlanLimitsState | null>(null);
  const [currency, setCurrency] = useState("EUR");
  const [trial, setTrial] = useState<TrialState>({ endsAt: null, eligible: true });
  const [emailDigest, setEmailDigest] = useState(true);
  const [messagePrefs, setMessagePrefs] = useState<MessagePrefs>(DEFAULT_PREFS);
  const [creditsTick, setCreditsTick] = useState(0);

  const refreshCredits = useCallback(() => setCreditsTick((v) => v + 1), []);

  useEffect(() => {
    fetch("/api/credits", { headers: { "x-timezone": Intl.DateTimeFormat().resolvedOptions().timeZone } })
      .then((r) => r.json())
      .then((d) => {
        setCredits(d.remaining ?? null);
        setBonusTokens(d.bonusTokens ?? 0);
        setPlan(d.plan ?? "free");
        if (d.limits) setLimits(d.limits);
        if (typeof d.currency === "string") setCurrency(d.currency);
        if (d.trial) setTrial(d.trial);
        if (typeof d.emailDigest === "boolean") setEmailDigest(d.emailDigest);
        if (d.messagePrefs) setMessagePrefs(d.messagePrefs);
      })
      .catch(() => null);
  }, [creditsTick]);

  return (
    <SidebarContext.Provider
      value={{
        credits,
        bonusTokens,
        plan,
        limits,
        currency,
        trial,
        emailDigest,
        setEmailDigest,
        messagePrefs,
        setMessagePrefs,
        refreshCredits,
        historyVersion,
        newSearchVersion,
        decrementCredits: () => {
          setBonusTokens((b) => {
            if (b > 0) return b - 1;
            setCredits((p) => (p !== null ? Math.max(0, p - 1) : null));
            return 0;
          });
        },
        refreshHistory: () => setHistoryVersion((v) => v + 1),
        triggerNewSearch: () => setNewSearchVersion((v) => v + 1),
        pendingHistoryId,
        setPendingHistoryId,
      }}
    >
      {children}
    </SidebarContext.Provider>
  );
}

export const useSidebar = () => useContext(SidebarContext);

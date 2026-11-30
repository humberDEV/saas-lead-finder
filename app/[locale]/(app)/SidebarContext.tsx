"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type MutableRefObject } from "react";
import type { SearchWorkspace, SearchHistoryItem } from "@/lib/search-workspace";
import type { AppSession } from "@/lib/app-session";
import type { BillingInterval } from "@/lib/plans";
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
  historyCache: MutableRefObject<{ rows: SearchHistoryItem[]; version: number } | null>;
  searchWorkspace: MutableRefObject<SearchWorkspace | null>;
  /** Last data each section loaded, shown at once when coming back while it refreshes. */
  sectionCache: MutableRefObject<Record<string, unknown>>;
  credits: number | null;
  bonusTokens: number;
  plan: string;
  limits: PlanLimitsState | null;
  /** ISO currency for deal values, from the visitor's country. */
  currency: string;
  billingInterval: BillingInterval;
  hasSubscription: boolean;
  /** Agency team: the signed-in person's role, their user id and, for a teammate, the owner's name. */
  teamRole: "owner" | "member" | null;
  actorId: string;
  teamOwnerName: string | null;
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
  historyCache: { current: null },
  searchWorkspace: { current: null },
  sectionCache: { current: {} },
  credits: null,
  bonusTokens: 0,
  plan: "free",
  limits: null,
  currency: "EUR",
  billingInterval: "monthly",
  hasSubscription: false,
  teamRole: null,
  actorId: "",
  teamOwnerName: null,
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

export function SidebarProvider({ children, initial }: { children: React.ReactNode; initial: AppSession }) {
  const historyCache = useRef<{ rows: SearchHistoryItem[]; version: number } | null>(null);
  const searchWorkspace = useRef<SearchWorkspace | null>(null);
  const sectionCache = useRef<Record<string, unknown>>({});
  const [credits, setCredits] = useState<number | null>(initial.remaining);
  const [bonusTokens, setBonusTokens] = useState(initial.bonusTokens);
  const [plan, setPlan] = useState(initial.plan);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [newSearchVersion, setNewSearchVersion] = useState(0);
  const [pendingHistoryId, setPendingHistoryId] = useState<string | null>(null);
  const [limits, setLimits] = useState<PlanLimitsState | null>(initial.limits);
  const [currency, setCurrency] = useState(initial.currency);
  const [trial, setTrial] = useState<TrialState>(initial.trial);
  const [emailDigest, setEmailDigest] = useState(initial.emailDigest);
  const [messagePrefs, setMessagePrefs] = useState<MessagePrefs>(initial.messagePrefs);
  const [billingInterval, setBillingInterval] = useState(initial.billingInterval);
  const [hasSubscription, setHasSubscription] = useState(initial.hasSubscription);
  const [teamRole, setTeamRole] = useState(initial.teamRole);
  const [teamOwnerName, setTeamOwnerName] = useState(initial.teamOwnerName);
  const actorId = initial.actorId;
  const [creditsTick, setCreditsTick] = useState(0);

  const refreshCredits = useCallback(() => setCreditsTick((v) => v + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/credits", { signal: controller.signal, headers: { "x-timezone": Intl.DateTimeFormat().resolvedOptions().timeZone } })
      .then((r) => { if (!r.ok) throw new Error("credits_failed"); return r.json(); })
      .then((d) => {
        setCredits(d.remaining ?? null);
        setBonusTokens(d.bonusTokens ?? 0);
        setPlan(d.plan ?? "free");
        if (d.billingInterval) setBillingInterval(d.billingInterval);
        if (typeof d.hasSubscription === "boolean") setHasSubscription(d.hasSubscription);
        if (d.teamRole !== undefined) setTeamRole(d.teamRole);
        if (d.teamOwnerName !== undefined) setTeamOwnerName(d.teamOwnerName);
        if (d.limits) setLimits(d.limits);
        if (typeof d.currency === "string") setCurrency(d.currency);
        if (d.trial) setTrial(d.trial);
        if (typeof d.emailDigest === "boolean") setEmailDigest(d.emailDigest);
        if (d.messagePrefs) setMessagePrefs(d.messagePrefs);
      })
      .catch(() => null);
    return () => controller.abort();
  }, [creditsTick]);

  return (
    <SidebarContext.Provider
      value={{
        historyCache,
        searchWorkspace,
        sectionCache,
        credits,
        bonusTokens,
        plan,
        limits,
        currency,
        billingInterval,
        hasSubscription,
        teamRole,
        actorId,
        teamOwnerName,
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

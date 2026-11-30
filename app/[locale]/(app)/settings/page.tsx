"use client";

import { useEffect, useState } from "react";
import { useUser, useClerk } from "@clerk/nextjs";
import { ArrowUpRight, LogOut, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSidebar } from "../SidebarContext";
import { ReferralCard } from "@/components/settings/ReferralCard";
import { BusinessProfileSettings } from "@/components/quotes/BusinessProfileSettings";
import { MessageSettings } from "@/components/settings/MessageSettings";
import { PlanSettings } from "@/components/settings/PlanSettings";
import { TeamSettings } from "@/components/settings/TeamSettings";
import { AssistantSettings } from "@/components/settings/AssistantSettings";
import { quoteHeading, quoteSecondary } from "@/components/quotes/quote-ui";

const sections = ["account", "team", "business", "messages", "assistants", "notifications", "referrals"] as const;
type SettingsSection = typeof sections[number];

export default function SettingsPage() {
  const t = useTranslations("settings");
  const tn = useTranslations("settingsLayout");
  const { user } = useUser();
  const { signOut } = useClerk();
  const { limits, emailDigest, setEmailDigest } = useSidebar();
  const [section, setSection] = useState<SettingsSection>("account");
  const [visited, setVisited] = useState<SettingsSection[]>(["account"]);
  useEffect(() => {
    const syncHash = () => {
      const hash = window.location.hash.slice(1);
      const key = hash === "business-profile" ? "business" : sections.find((value) => value === hash) ?? "account";
      setSection(key);
      setVisited((current) => current.includes(key) ? current : [...current, key]);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);
  const [savingDigest, setSavingDigest] = useState(false);
  const [digestError, setDigestError] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [sessionError, setSessionError] = useState(false);

  async function toggleDigest() {
    if (savingDigest) return;
    const next = !emailDigest;
    setSavingDigest(true);
    setDigestError(false);
    setEmailDigest(next);
    try {
      const response = await fetch("/api/me/prefs", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ emailDigest: next }) });
      if (!response.ok) throw new Error("prefs_failed");
    } catch {
      setEmailDigest(!next);
      setDigestError(true);
    } finally {
      setSavingDigest(false);
    }
  }

  const displayName = user?.fullName || [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.username || tn("account");
  const email = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses?.[0]?.emailAddress ?? "";

  return <div className="h-full overflow-y-auto">
    <main className="mx-auto w-full max-w-[1200px] px-4 pb-24 pt-8 sm:px-6 lg:px-10 lg:pt-10">
      <header className="mb-8">
        <h1 className={quoteHeading}>{tn("title")}</h1>
        <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-ink-muted">{tn("subtitle")}</p>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[180px_minmax(0,1fr)]">
        <fieldset className="flex min-w-0 gap-1 overflow-x-auto pb-1 [scrollbar-width:none] lg:sticky lg:top-6 lg:flex-col">
          <legend className="sr-only">{tn("navigation")}</legend>
          {sections.map((key) => <label key={key} className="relative shrink-0 cursor-pointer">
            <input className="peer sr-only" type="radio" name="settings-section" checked={section === key} onChange={() => {
              setSection(key);
              setVisited((current) => current.includes(key) ? current : [...current, key]);
              const hash = key === "business" ? "#business-profile" : key === "account" ? "" : `#${key}`;
              window.history.replaceState(window.history.state, "", `${window.location.pathname}${hash}`);
            }} />
            <span className="flex min-h-12 items-center rounded-full px-4 text-sm text-ink-muted transition-colors duration-150 hover:bg-surface hover:text-ink peer-checked:bg-surface-raised peer-checked:text-ink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-accent">{tn(key)}</span>
          </label>)}
        </fieldset>
        <div className="min-w-0">
          <div hidden={section !== "account"} className="space-y-6">
            <PlanSettings />
            <section className="rounded-[28px] bg-surface p-5 sm:p-7" aria-labelledby="account-heading">
              <h2 id="account-heading" className="font-display text-xl font-medium text-ink">{t("sectionAccount")}</h2>
              <div className="mt-4 flex items-center gap-3">
                {user?.imageUrl && <img src={user.imageUrl} alt="" className="h-11 w-11 shrink-0 rounded-full object-cover" />}
                <div className="min-w-0"><p className="break-words text-base text-ink">{displayName}</p><p className="mt-0.5 break-all text-sm text-ink-muted">{email}</p></div>
              </div>
              <div className="mt-5 flex flex-wrap gap-3">
                <button type="button" onClick={async () => {
                  setSigningOut(true);
                  setSessionError(false);
                  try { await signOut({ redirectUrl: "/" }); } catch { setSigningOut(false); setSessionError(true); }
                }} disabled={signingOut} className={quoteSecondary}><LogOut size={16} aria-hidden />{t(signingOut ? "signOutLoading" : "signOutLabel")}</button>
              </div>
              {sessionError && <p role="alert" className="mt-2 text-sm text-danger">{tn("sessionError")}</p>}
            </section>
          </div>
          <div hidden={section !== "team"}>
            <section className="rounded-[28px] bg-surface p-5 sm:p-7" aria-labelledby="team-heading">
              <h2 id="team-heading" className="font-display text-xl font-medium text-ink">{tn("team")}</h2>
              {visited.includes("team") && <TeamSettings />}
            </section>
          </div>
          <div hidden={section !== "business"}>{visited.includes("business") && <BusinessProfileSettings />}</div>
          <div hidden={section !== "messages"}>
            <section className="rounded-[28px] bg-surface p-5 sm:p-7" aria-labelledby="messages-heading">
              <h2 id="messages-heading" className="font-display text-xl font-medium text-ink">{t("sectionMessages")}</h2>
              {visited.includes("messages") && <MessageSettings />}
            </section>
          </div>
          <div hidden={section !== "assistants"}>
            <section className="rounded-[28px] bg-surface p-5 sm:p-7" aria-labelledby="assistants-heading">
              <h2 id="assistants-heading" className="font-display text-xl font-medium text-ink">{tn("assistants")}</h2>
              {visited.includes("assistants") && <AssistantSettings />}
            </section>
          </div>
          <div hidden={section !== "notifications"}>
            <section className="rounded-[28px] bg-surface p-5 sm:p-7" aria-labelledby="notifications-heading">
              <h2 id="notifications-heading" className="font-display text-xl font-medium text-ink">{tn("notifications")}</h2>
              <div className="mt-5 flex items-start gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-base text-ink">{limits?.proCrm ? t("digestDaily") : t("digestWeekly")}</p>
                  <p className="mt-1 max-w-lg text-sm leading-relaxed text-ink-muted">{limits?.proCrm ? t("digestDailySub") : t("digestWeeklySub")}</p>
                </div>
                <button type="button" role="switch" aria-checked={emailDigest} aria-label={limits?.proCrm ? t("digestDaily") : t("digestWeekly")} disabled={savingDigest} onClick={toggleDigest}
                  className={`inline-flex h-12 w-14 shrink-0 items-center rounded-full px-1.5 transition-colors duration-150 disabled:opacity-60 ${emailDigest ? "bg-accent" : "bg-line"}`}>
                  <span className={`h-6 w-6 rounded-full bg-on-accent transition-transform duration-150 ${emailDigest ? "translate-x-5" : "translate-x-0"}`} />
                </button>
              </div>
              {digestError && <p role="alert" className="mt-3 text-sm text-danger">{tn("saveError")}</p>}
            </section>
          </div>
          <div hidden={section !== "referrals"}>
            <section className="rounded-[28px] bg-surface p-5 sm:p-7" aria-labelledby="referral-heading">
              <h2 id="referral-heading" className="font-display text-xl font-medium text-ink">{t("sectionReferral")}</h2>
              {visited.includes("referrals") && <ReferralCard />}
            </section>
          </div>
          <footer className="mt-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-2 px-1 text-sm text-ink-muted">
            <span>{tn("help")}</span>
            <a href="mailto:huntly@outlook.es?subject=Feedback%20Huntly" className="inline-flex min-h-11 items-center gap-2 text-accent-ink transition-colors duration-150 hover:text-ink"><Mail size={16} aria-hidden />{t("feedbackLabel")}<ArrowUpRight size={14} aria-hidden /></a>
          </footer>
        </div>
      </div>
    </main>
  </div>;
}

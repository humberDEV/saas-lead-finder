"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { btn } from "@/components/app/buttons";

export default function JoinTeam({ token, locale }: { token: string; locale: string }) {
  const t = useTranslations("team.join");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join() {
    setJoining(true);
    setError(null);
    try {
      const response = await fetch("/api/team/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error ?? "failed");
      // Full load: the app shell must pick up the team's account.
      window.location.assign(`/${locale}/dashboard`);
    } catch (err) {
      const code = (err as Error).message;
      setError(["full", "inactive", "own_plan", "already_member", "own_team"].includes(code) ? t(`errors.${code}.title`) : t("failed"));
      setJoining(false);
    }
  }

  return (
    <div className="mt-7">
      <button type="button" onClick={join} disabled={joining} className={`${btn("primary", "lg")} w-full`}>
        {joining && <Loader2 size={17} className="animate-spin" aria-hidden />}
        {t(joining ? "joining" : "cta")}
      </button>
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
      <p className="mt-4 text-xs leading-relaxed text-ink-faint">{t("note")}</p>
    </div>
  );
}

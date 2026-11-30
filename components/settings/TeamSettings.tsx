"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, Loader2, RefreshCw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { btn } from "@/components/app/buttons";
import { quoteInput } from "@/components/quotes/quote-ui";

type Person = { id: string; name: string | null; email: string | null };
type Team =
  | { available: false; unavailable?: boolean; seats: number }
  | { available: true; role: "owner" | "member"; seats: number; actorId: string; owner: Person; members: (Person & { joinedAt: string })[]; inviteUrl: string | null };

function Avatar({ person }: { person: Person }) {
  const letter = (person.name || person.email || "·").charAt(0).toUpperCase();
  return <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-raised text-sm text-ink">{letter}</span>;
}

/** Agency: up to 3 people share the account. Invite by link, remove, or leave. */
export function TeamSettings() {
  const t = useTranslations("team.settings");
  const locale = useLocale();
  const [team, setTeam] = useState<Team | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(false);
    fetch(`/api/team?locale=${locale}`, { cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("failed"); return response.json(); })
      .then(setTeam)
      .catch(() => setError(true));
  }, [locale]);
  useEffect(load, [load]);

  async function call(method: "POST" | "DELETE", body: Record<string, unknown>, key: string) {
    setBusy(key);
    setError(false);
    try {
      const response = await fetch("/api/team", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, locale }) });
      if (!response.ok) throw new Error("failed");
      return await response.json();
    } catch {
      setError(true);
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function invite(action: "invite" | "rotate") {
    const data = await call("POST", { action }, action);
    if (data?.inviteUrl && team?.available) setTeam({ ...team, inviteUrl: data.inviteUrl });
  }

  async function remove(userId: string, leaving: boolean) {
    const data = await call("DELETE", { userId }, userId);
    setConfirm(null);
    if (!data) return;
    // Leaving changes whose account this person works on: reload the app.
    if (leaving) window.location.assign(`/${locale}/start`);
    else load();
  }

  async function copy(url: string) {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  if (!team && !error) return <div className="mt-5 h-28 animate-pulse rounded-[20px] bg-canvas motion-reduce:animate-none" role="status" aria-label={t("loading")} />;
  if (!team) return <p role="alert" className="mt-4 text-sm text-ink-muted">{t("error")} <button type="button" onClick={load} className="text-accent-ink hover:text-ink">{t("retry")}</button></p>;

  if (!team.available) {
    return (
      <div className="mt-4">
        <p className="max-w-lg text-[15px] leading-relaxed text-ink-muted">{team.unavailable ? t("unavailable") : t("upsell", { seats: team.seats })}</p>
        {!team.unavailable && <Link href={`/${locale}/pricing?plan=agency&from=team`} className={`${btn("secondary")} mt-4`}>{t("seeAgency")}</Link>}
      </div>
    );
  }

  const owner = team.role === "owner";
  const people = [{ ...team.owner, isOwner: true }, ...team.members.map((member) => ({ ...member, isOwner: false }))];
  const seatsLeft = team.seats - people.length;

  return (
    <div className="mt-4 space-y-6">
      <p className="text-[15px] text-ink-muted">
        {owner ? t("ownerIntro", { used: people.length, seats: team.seats }) : t("memberIntro", { name: team.owner.name ?? team.owner.email ?? "" })}
      </p>

      <ul className="space-y-2">
        {people.map((person) => {
          const isMe = person.id === team.actorId;
          return (
            <li key={person.id} className="flex flex-wrap items-center gap-3 rounded-[20px] bg-canvas px-4 py-3">
              <Avatar person={person} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[15px] text-ink">{person.name || person.email}{isMe && <span className="text-ink-muted"> · {t("you")}</span>}</p>
                <p className="truncate text-sm text-ink-muted">{person.isOwner ? t("roleOwner") : t("roleMember")}{person.name && person.email ? ` · ${person.email}` : ""}</p>
              </div>
              {!person.isOwner && (owner || isMe) && (
                confirm === person.id ? (
                  <span className="flex items-center gap-2">
                    <button type="button" onClick={() => remove(person.id, isMe)} disabled={busy === person.id} className={`${btn("secondary", "sm")} !text-danger`}>
                      {busy === person.id && <Loader2 size={14} className="animate-spin" aria-hidden />}{t(isMe ? "confirmLeave" : "confirmRemove")}
                    </button>
                    <button type="button" onClick={() => setConfirm(null)} className={btn("ghost", "sm")}>{t("cancel")}</button>
                  </span>
                ) : (
                  <button type="button" onClick={() => setConfirm(person.id)} className={btn("ghost", "sm")}>{t(isMe ? "leave" : "remove")}</button>
                )
              )}
            </li>
          );
        })}
      </ul>

      {owner && (
        <div>
          <h3 className="text-[15px] text-ink">{t("inviteTitle")}</h3>
          <p className="mt-1 max-w-lg text-sm leading-relaxed text-ink-muted">{seatsLeft > 0 ? t("inviteHint", { count: seatsLeft }) : t("full")}</p>
          {seatsLeft > 0 && (team.inviteUrl ? (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <label className="sr-only" htmlFor="team-invite">{t("inviteTitle")}</label>
              <input id="team-invite" readOnly value={team.inviteUrl} onFocus={(event) => event.target.select()} className={`${quoteInput} !rounded-full px-5 text-sm`} />
              <button type="button" onClick={() => copy(team.inviteUrl!)} className={btn("primary")}>
                {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{t(copied ? "copied" : "copy")}
              </button>
              <button type="button" onClick={() => invite("rotate")} disabled={busy === "rotate"} title={t("rotateHint")} className={btn("ghost")}>
                <RefreshCw size={16} className={busy === "rotate" ? "animate-spin" : ""} aria-hidden />{t("rotate")}
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => invite("invite")} disabled={busy === "invite"} className={`${btn("primary")} mt-3`}>
              {busy === "invite" && <Loader2 size={16} className="animate-spin" aria-hidden />}{t("createLink")}
            </button>
          ))}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{t("error")}</p>}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useUser } from "@clerk/nextjs";
import { Check } from "lucide-react";
import { useSidebar } from "@/app/[locale]/(app)/SidebarContext";
import { TONES, buildMessages, type MessagePrefs, type Tone } from "@/lib/messages/library";

const SAMPLE = {
  es: { name: "Barbería El Rincón", address: "Calle Mayor 3, 28013 Madrid, España", phone: "+34 612 345 678", rating: 4.8, reviewCount: 132, hasWebsite: false, niche: "barberías" },
  latam: { name: "Barbería El Rincón", address: "Av. Juárez 120, Guadalajara, Jal., México", phone: "+52 33 1234 5678", rating: 4.8, reviewCount: 132, hasWebsite: false, niche: "barberías" },
};

/** Tone, what you sell and the name you sign with — with the message updating live. */
export function MessageSettings() {
  const t = useTranslations("messageSettings");
  const locale = useLocale();
  const { user } = useUser();
  const { messagePrefs, setMessagePrefs } = useSidebar();
  const [draft, setDraft] = useState<MessagePrefs>(messagePrefs);
  const [sample, setSample] = useState<"es" | "latam">("es");
  const [saved, setSaved] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => { setDraft(messagePrefs); }, [messagePrefs]);

  const save = (next: MessagePrefs) => {
    setDraft(next);
    setMessagePrefs(next);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      fetch("/api/me/prefs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tone: next.tone, offerKind: next.offer.kind, offerText: next.offer.text ?? "", senderName: next.sender ?? "" }),
      }).then((r) => { if (r.ok) { setSaved(true); window.setTimeout(() => setSaved(false), 1500); } }).catch(() => {});
    }, 500);
  };

  const sender = draft.sender ?? user?.firstName ?? "";
  const preview = useMemo(
    () => buildMessages(SAMPLE[sample], { ...draft, sender: sender || null }, locale === "en" ? "en" : "es"),
    [draft, sender, sample, locale]
  );

  return (
    <div className="space-y-6 px-5 py-5">
      <div>
        <label htmlFor="sender-name" className="text-sm font-medium text-ink">{t("name")}</label>
        <p className="mt-1 text-xs text-ink-faint">{t("nameHint")}</p>
        <input
          id="sender-name"
          value={draft.sender ?? ""}
          placeholder={user?.firstName ?? t("namePlaceholder")}
          onChange={(event) => save({ ...draft, sender: event.target.value })}
          maxLength={60}
          className="mt-2 h-11 w-full max-w-sm rounded-full bg-canvas px-5 text-[15px] text-ink placeholder:text-ink-faint focus:outline focus:outline-2 focus:outline-accent"
        />
      </div>

      <div>
        <p className="text-sm font-medium text-ink">{t("offer")}</p>
        <div role="radiogroup" aria-label={t("offer")} className="mt-2 inline-flex rounded-full bg-canvas p-1">
          {(["web", "custom"] as const).map((kind) => (
            <button key={kind} type="button" role="radio" aria-checked={draft.offer.kind === kind} onClick={() => save({ ...draft, offer: { ...draft.offer, kind } })} className={`h-9 rounded-full px-4 text-sm transition-colors duration-150 ${draft.offer.kind === kind ? "bg-surface-raised text-ink shadow-soft" : "text-ink-muted hover:text-ink"}`}>
              {t(`offerKinds.${kind}`)}
            </button>
          ))}
        </div>
        {draft.offer.kind === "custom" && (
          <div className="mt-3 flex max-w-xl items-center gap-2 rounded-full bg-canvas pl-5 focus-within:outline focus-within:outline-2 focus-within:outline-accent">
            <span className="shrink-0 text-[15px] text-ink-muted">{t("offerPrefix")}</span>
            <label htmlFor="offer-text" className="sr-only">{t("offer")}</label>
            <input id="offer-text" value={draft.offer.text ?? ""} onChange={(event) => save({ ...draft, offer: { kind: "custom", text: event.target.value } })} placeholder={t("offerPlaceholder")} maxLength={140} className="h-11 min-w-0 flex-1 bg-transparent pr-5 text-[15px] text-ink placeholder:text-ink-faint outline-none" />
          </div>
        )}
      </div>

      <div>
        <p className="text-sm font-medium text-ink">{t("tone")}</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {TONES.map((tone: Tone) => (
            <button key={tone} type="button" aria-pressed={draft.tone === tone} onClick={() => save({ ...draft, tone })} className={`rounded-[18px] px-4 py-3 text-left transition-colors duration-150 ${draft.tone === tone ? "bg-accent-soft ring-1 ring-accent/50" : "bg-canvas hover:bg-surface-raised"}`}>
              <span className="block text-sm text-ink">{t(`tones.${tone}.name`)}</span>
              <span className="mt-0.5 block text-xs text-ink-muted">{t(`tones.${tone}.hint`)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-[22px] bg-canvas p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-ink-muted">{t("preview")}</p>
          <div className="flex items-center gap-3">
            {saved && <span className="inline-flex items-center gap-1 text-xs text-success"><Check className="h-3.5 w-3.5" strokeWidth={2} />{t("saved")}</span>}
            {locale !== "en" && (
              <div role="radiogroup" aria-label={t("country")} className="inline-flex rounded-full bg-surface p-0.5 text-xs">
                {(["es", "latam"] as const).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={sample === v} onClick={() => setSample(v)} className={`h-7 rounded-full px-3 transition-colors duration-150 ${sample === v ? "bg-surface-raised text-ink" : "text-ink-faint hover:text-ink"}`}>{t(`countries.${v}`)}</button>
                ))}
              </div>
            )}
          </div>
        </div>
        <p className="mt-3 text-xs text-ink-faint">{t("previewFirst")}</p>
        <p className="mt-1 whitespace-pre-line text-[15px] leading-relaxed text-ink">{preview.whatsappFirst}</p>
        <p className="mt-4 text-xs text-ink-faint">{t("previewCall")}</p>
        <p className="mt-1 text-[15px] leading-relaxed text-ink-muted">{preview.callOpener}</p>
        <p className="mt-4 text-xs text-ink-faint">{t("countryNote")}</p>
      </div>
    </div>
  );
}

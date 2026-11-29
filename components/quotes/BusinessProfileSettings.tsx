"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import type { BusinessProfile } from "@/lib/quotes/model";
import { quoteInput, quotePrimary, quoteRequest, quoteSecondary } from "./quote-ui";

export function BusinessProfileSettings() {
  const t = useTranslations("quotes");
  const [profile, setProfile] = useState<BusinessProfile | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    quoteRequest<{ profile: BusinessProfile }>("/api/business-profile", { signal: controller.signal })
      .then((data) => setProfile(data.profile))
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [retry]);

  function update(key: keyof BusinessProfile, value: string | number) {
    setProfile((current) => current && { ...current, [key]: value });
    setSaved(false);
    setError("");
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !profile) return;
    setBusy(true);
    setSaved(false);
    setError("");
    try {
      if (file && (file.size > 2 * 1024 * 1024 || !["image/png", "image/jpeg", "image/webp"].includes(file.type))) {
        throw new Error("invalid_logo");
      }
      const form = new FormData();
      form.set("profile", JSON.stringify(profile));
      if (file) form.set("logo", file);
      const next = await quoteRequest<{ profile: BusinessProfile }>("/api/business-profile", { method: "PUT", body: form });
      setProfile(next.profile);
      setFile(null);
      setFileKey((key) => key + 1);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id="business-profile" className="scroll-mt-4 rounded-[28px] bg-surface p-4 text-ink sm:p-6">
      <h2 id="business-profile-title" className="font-display text-xl font-medium">{t("business.title")}</h2>
      <p className="mt-1 text-sm text-ink-muted">{t("business.subtitle")}</p>
      {!profile ? (
        <div className="mt-4 space-y-2">
          {error ? <>
            <p role="alert" className="text-sm text-ink-muted">{t(error === "unavailable" ? "errors.unavailable" : "errors.load")}</p>
            <button type="button" className={quoteSecondary} onClick={() => { setError(""); setRetry((n) => n + 1); }}>{t("retry")}</button>
          </> : <p role="status" className="text-sm text-ink-muted">{t("loading")}</p>}
        </div>
      ) : (
        <form method="post" onSubmit={save} aria-labelledby="business-profile-title" className="mt-5 grid gap-4 sm:grid-cols-2">
          {(["businessName", "taxId", "email", "phone"] as const).map((key) => (
            <label key={key} className="min-w-0 space-y-1 text-sm text-ink-muted">
              <span>{t(`business.${key}`)}</span>
              <input name={key} className={quoteInput} required={key === "businessName"} type={key === "email" ? "email" : key === "phone" ? "tel" : "text"}
                autoComplete={{ businessName: "organization", taxId: "off", email: "email", phone: "tel" }[key]}
                maxLength={{ businessName: 160, taxId: 80, email: 254, phone: 50 }[key]} value={profile[key]} onChange={(event) => update(key, event.target.value)} />
            </label>
          ))}
          <label className="space-y-1 text-sm text-ink-muted sm:col-span-2">
            <span>{t("customer.address")}</span>
            <textarea name="address" rows={2} className={quoteInput} autoComplete="street-address" maxLength={500} value={profile.address} onChange={(event) => update("address", event.target.value)} />
          </label>
          <div className="min-w-0 sm:col-span-2">
            <label className="block space-y-1 text-sm text-ink-muted">
              <span>{t("business.logo")}</span>
              <input key={fileKey} name="logo" type="file" className={`${quoteInput} file:mr-2 file:rounded-md file:border-0 file:bg-surface-raised file:px-2 file:py-1 file:text-ink`}
                accept="image/png,image/jpeg,image/webp" aria-describedby="business-logo-hint" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setSaved(false); setError(""); }} />
            </label>
            <p id="business-logo-hint" className="mt-1 text-xs text-ink-muted">{t("business.logoHint")}</p>
            {(profile.logoUrl || file) && <div className="mt-2 flex items-center gap-3">
              {profile.logoUrl && <img src={profile.logoUrl} alt="" className="h-10 max-w-24 rounded-md bg-surface-raised object-contain" />}
              <button type="button" className={quoteSecondary} onClick={() => { update("logoUrl", ""); setFile(null); setFileKey((key) => key + 1); }}>{t("business.removeLogo")}</button>
            </div>}
          </div>
          <label className="space-y-1 text-sm text-ink-muted">
            <span>{t("business.brandColor")}</span>
            <input name="brand-color" type="color" className={`${quoteInput} max-w-24 cursor-pointer`} value={profile.brandColor} onChange={(event) => update("brandColor", event.target.value)} />
          </label>
          <label className="space-y-1 text-sm text-ink-muted">
            <span>{t("currency")}</span>
            <select name="currency" className={quoteInput} value={profile.currency} onChange={(event) => update("currency", event.target.value)}>
              {SUPPORTED_CURRENCIES.map((code) => <option key={code}>{code}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm text-ink-muted">
            <span>{t("taxRate")}</span>
            <input name="tax-rate" type="number" min="0" max="100" step="0.01" className={quoteInput} value={profile.taxRate} onChange={(event) => update("taxRate", Number(event.target.value))} />
          </label>
          <label className="space-y-1 text-sm text-ink-muted">
            <span>{t("business.validity")}</span>
            <input name="validity" type="number" min="1" max="365" step="1" required className={quoteInput} value={profile.defaultValidityDays || ""} onChange={(event) => update("defaultValidityDays", Number(event.target.value))} />
          </label>
          <label className="space-y-1 text-sm text-ink-muted sm:col-span-2">
            <span>{t("business.defaultTerms")}</span>
            <textarea name="terms" rows={3} className={quoteInput} maxLength={10000} value={profile.defaultTerms} onChange={(event) => update("defaultTerms", event.target.value)} />
          </label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <button className={quotePrimary} disabled={busy} type="submit">{t(busy ? "saving" : "business.save")}</button>
            {saved && <span role="status" className="text-sm text-success">{t("business.saved")}</span>}
            {error && <span role="alert" className="text-sm text-danger">{t(error === "invalid_logo" ? "errors.invalid_logo" : "errors.failed")}</span>}
          </div>
        </form>
      )}
    </section>
  );
}

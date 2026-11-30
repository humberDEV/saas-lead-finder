"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";

type ReferralClaimFormProps = {
  onSuccess?: (referrerName: string | null) => void;
  compact?: boolean;
};

export function ReferralClaimForm({ onSuccess, compact }: ReferralClaimFormProps) {
  const t = useTranslations("referral.claim");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || loading) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/referral", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        const key = data.error as string | undefined;
        setError(
          key === "already_referred"
            ? t("errorAlready")
            : key === "self_referral"
              ? t("errorSelf")
              : t("errorInvalid")
        );
        return;
      }

      setSuccess(true);
      onSuccess?.(data.referrerName ?? null);
    } catch {
      setError(t("errorInvalid"));
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <p className="text-sm text-success text-center py-2">{t("success")}</p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <input
        type="text"
        value={code}
        onChange={(e) => {
          setCode(e.target.value);
          setError(null);
        }}
        placeholder={t("placeholder")}
        autoComplete="off"
        spellCheck={false}
        className={`w-full min-h-12 text-ink bg-canvas border rounded-[14px] px-3.5 text-base placeholder:text-ink-faint focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
          error ? "border-danger" : "border-line"
        }`}
      />
      {error ? <p className="text-xs text-danger">{error}</p> : null}
      <button
        type="submit"
        disabled={!code.trim() || loading}
        className="w-full inline-flex min-h-12 items-center justify-center gap-2 rounded-[14px] bg-accent hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed text-on-accent text-sm font-medium transition-colors duration-150"
      >
        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
        {t("submit")}
      </button>
      <p className="text-[11px] text-ink-faint leading-relaxed text-center">{t("hint")}</p>
    </form>
  );
}

"use client";

import { useEffect, useState } from "react";
import { Copy, CopyCheck, Gift, Users, UserCheck, Ticket } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSidebar } from "@/app/[locale]/(app)/SidebarContext";
import { ReferralClaimForm } from "@/components/referral/ReferralClaimForm";

type ReferralData = {
  referralCode: string | null;
  referralUrl: string | null;
  bonusTokens: number;
  canClaimReferral?: boolean;
  hasReferrer?: boolean;
  stats: { total: number; paid: number; pending: number };
};

function CopyRow({
  label,
  value,
  copyLabel,
  copiedLabel,
}: {
  label: string;
  value: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium text-ink-muted">{label}</p>
      <div className="flex gap-2">
        <div className="flex min-h-10 flex-1 min-w-0 items-center truncate rounded-[12px] border border-line bg-canvas px-3  text-xs text-ink-muted">
          {value}
        </div>
        <button
          type="button"
          onClick={copy}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-[12px] border border-line px-3 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-ink"
        >
          {copied ? <CopyCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          {copied ? copiedLabel : copyLabel}
        </button>
      </div>
    </div>
  );
}

export function ReferralCard() {
  const tClaim = useTranslations("referral.claim");
  const tInvite = useTranslations("referral.invite");
  const { refreshCredits } = useSidebar();
  const [data, setData] = useState<ReferralData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    fetch("/api/referral")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setData(d);

      })
      .catch(() => null)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [refreshCredits]);

  if (loading) {
    return (
      <div className="px-5 py-6 animate-pulse space-y-3">
        <div className="h-4 w-2/3 rounded bg-line" />
        <div className="h-10 rounded-[20px] bg-line" />
      </div>
    );
  }

  if (!data?.referralUrl || !data.referralCode) return null;

  return (
    <div className="space-y-5 pt-5">
      {data.canClaimReferral ? (
        <div className="space-y-3">
          <div className="flex gap-2.5">
            <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-accent-ink" />
            <div>
              <p className="text-sm font-medium text-ink">{tClaim("title")}</p>
              <p className="text-xs text-ink-muted mt-1">{tClaim("desc")}</p>
            </div>
          </div>
          <ReferralClaimForm
            compact
            onSuccess={() => { refreshCredits(); load(); }}
          />
        </div>
      ) : null}

      <div>
        <p className="text-sm font-medium text-ink">{tInvite("title")}</p>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">{tInvite("desc")}</p>
      </div>

      <div className="space-y-3">
        <CopyRow
          label={tInvite("copyLinkLabel")}
          value={data.referralUrl}
          copyLabel={tInvite("copyLink")}
          copiedLabel={tInvite("copied")}
        />
        <CopyRow
          label={tInvite("copyCodeLabel")}
          value={data.referralCode}
          copyLabel={tInvite("copyCode")}
          copiedLabel={tInvite("copied")}
        />
      </div>

      <div className="grid grid-cols-3 divide-x divide-line border-y border-line py-3">
        <StatBox icon={Users} label={tInvite("statInvited")} value={data.stats.total} />
        <StatBox icon={UserCheck} label={tInvite("statPending")} value={data.stats.pending} />
        <StatBox
          icon={Gift}
          label={tInvite("statRewarded")}
          value={data.stats.paid}
          highlight={data.stats.paid > 0}
        />
      </div>

      {data.bonusTokens > 0 ? (
        <p className="text-xs font-medium tabular-nums text-accent-ink">
          {tInvite("bonusBalance", { count: data.bonusTokens })}
        </p>
      ) : null}

      {data.hasReferrer ? (
        <p className="text-xs font-medium text-accent-ink">{tInvite("linkedNote")}</p>
      ) : null}

      <p className="text-[11px] text-ink-faint leading-relaxed">{tInvite("finePrint")}</p>
    </div>
  );
}

function StatBox({
  icon: Icon,
  label,
  value,
  highlight,
}: {
  icon: typeof Users;
  label: string;
  value: number;
  highlight?: boolean;
}) {
  return (
    <div className="px-2.5 text-center">
      <Icon className={`mx-auto mb-1 h-3.5 w-3.5 ${highlight ? "text-accent-ink" : "text-ink-faint"}`} />
      <p className={`text-base font-medium tabular-nums ${highlight ? "text-accent-ink" : "text-ink"}`}>
        {value}
      </p>
      <p className="mt-0.5 text-[10px] leading-tight text-ink-muted">
        {label}
      </p>
    </div>
  );
}

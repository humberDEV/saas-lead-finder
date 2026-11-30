"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useUser } from "@clerk/nextjs";
import { useSidebar } from "./SidebarContext";
import { PLAN_LIMITS } from "@/lib/plans";

export default function MobileHeader() {
  const t = useTranslations("appNav");
  const locale = useLocale();
  const { user } = useUser();
  const { credits, plan, limits } = useSidebar();
  const limit = limits?.searches ?? PLAN_LIMITS[plan] ?? 0;
  const displayName = user?.firstName || user?.username || "";
  const low = credits !== null && credits / Math.max(1, limit) <= 0.2;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between bg-canvas px-4 md:hidden">
      <Link href={`/${locale}/dashboard`} className="font-display text-[19px] font-medium tracking-[-0.02em] text-ink">
        Hunt<span className="text-accent">ly</span>
      </Link>
      <div className="flex items-center gap-3">
        {credits !== null && (
          <Link href={`/${locale}/pricing`} className={`rounded-full bg-surface px-3 py-1.5 text-xs tabular-nums ${low ? "text-warning" : "text-ink-muted"}`} aria-label={t("searchesLeft")}>
            {credits}/{limit}
          </Link>
        )}
        <Link href={`/${locale}/settings`} aria-label={t("settings")}>
          {user?.imageUrl ? <img src={user.imageUrl} alt="" className="h-8 w-8 rounded-full object-cover" /> : <span className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-raised text-sm text-ink">{(displayName || "·").charAt(0).toUpperCase()}</span>}
        </Link>
      </div>
    </header>
  );
}

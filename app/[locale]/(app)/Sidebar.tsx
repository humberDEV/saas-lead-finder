"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useUser } from "@clerk/nextjs";
import { Bookmark, ChevronLeft, ChevronRight, FileText, Handshake, Plus, Search, Settings2, Sun } from "lucide-react";
import { useSidebar } from "./SidebarContext";
import { PLAN_LIMITS } from "@/lib/plans";

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
}

export const APP_NAV = [
  { href: "/dashboard", key: "today", icon: Sun },
  { href: "/search", key: "search", icon: Search },
  { href: "/crm", key: "leads", icon: Bookmark },
  { href: "/pipeline", key: "pipeline", icon: Handshake },
  { href: "/quotes", key: "quotes", icon: FileText },
] as const;

export function isNavActive(pathname: string, href: string) {
  return pathname.endsWith(href) || pathname.includes(`${href}/`);
}

function planLabel(plan: string) {
  return ({ free: "Free", go: "Go", pro: "Pro", agency: "Agency" } as Record<string, string>)[plan] ?? plan;
}

/** Searches left as a segmented meter: discrete steps, never a gradient. */
function SearchMeter({ left, limit }: { left: number; limit: number }) {
  const segments = 12;
  const lit = limit > 0 ? Math.round((Math.max(0, left) / limit) * segments) : 0;
  const tone = left <= 0 ? "bg-danger" : left / Math.max(1, limit) <= 0.2 ? "bg-warning" : "bg-accent";
  return (
    <div className="mt-2 flex gap-[3px]" aria-hidden>
      {Array.from({ length: segments }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i < lit ? tone : "bg-line"}`} />)}
    </div>
  );
}

export default function Sidebar({ isOpen, onToggle }: SidebarProps) {
  const t = useTranslations("appNav");
  const locale = useLocale();
  const { user } = useUser();
  const { credits, bonusTokens, plan, limits, trial, triggerNewSearch, searchWorkspace } = useSidebar();
  const router = useRouter();
  const pathname = usePathname();
  const displayName = user?.firstName || user?.username || "";
  const limit = limits?.searches ?? PLAN_LIMITS[plan] ?? 0;
  const trialDaysLeft = trial.endsAt ? Math.max(0, Math.ceil((new Date(trial.endsAt).getTime() - Date.now()) / 86_400_000)) : null;

  const newSearch = () => {
    searchWorkspace.current = null;
    if (pathname.includes("/search")) triggerNewSearch();
    else router.push(`/${locale}/search`);
  };

  const item = (active: boolean) =>
    `group flex h-10 items-center gap-3 rounded-full text-[15px] transition-colors duration-150 ${isOpen ? "px-4" : "justify-center"} ${
      active ? "bg-surface-raised text-ink" : "text-ink-muted hover:bg-surface hover:text-ink"
    }`;

  return (
    <aside className={`${isOpen ? "w-60" : "w-[72px]"} flex h-dvh shrink-0 flex-col bg-canvas transition-[width] duration-200 ease-out`}>
      <div className={`flex h-16 shrink-0 items-center ${isOpen ? "justify-between pl-6 pr-3" : "justify-center"}`}>
        {isOpen && (
          <Link href={`/${locale}/dashboard`} className="font-display text-[20px] font-medium tracking-[-0.02em] text-ink">
            Hunt<span className="text-accent">ly</span>
          </Link>
        )}
        <button type="button" onClick={onToggle} title={isOpen ? t("collapse") : t("expand")} aria-label={isOpen ? t("collapse") : t("expand")} className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-faint transition-colors duration-150 hover:bg-surface hover:text-ink">
          {isOpen ? <ChevronLeft className="h-4 w-4" strokeWidth={1.75} /> : <ChevronRight className="h-4 w-4" strokeWidth={1.75} />}
        </button>
      </div>

      <div className="px-3">
        <button type="button" onClick={newSearch} title={t("newSearch")} aria-label={!isOpen ? t("newSearch") : undefined} className={`group flex h-11 w-full items-center gap-2 rounded-full bg-accent text-[15px] font-medium text-on-accent transition-colors duration-150 hover:bg-accent-hover ${isOpen ? "px-4" : "justify-center"}`}>
          <Plus className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:rotate-90" strokeWidth={2} />
          {isOpen && <span>{t("newSearch")}</span>}
        </button>
      </div>

      <nav aria-label={t("label")} className="mt-5 space-y-1 px-3">
        {APP_NAV.map(({ href, key, icon: Icon }) => {
          const active = isNavActive(pathname, href);
          return (
            <Link key={href} href={`/${locale}${href}`} prefetch={true} aria-current={active ? "page" : undefined} title={!isOpen ? t(key) : undefined} aria-label={!isOpen ? t(key) : undefined} className={item(active)}>
              <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? "text-accent" : ""}`} strokeWidth={1.75} />
              {isOpen && <span className="truncate">{t(key)}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="flex-1" />

      <div className="space-y-3 px-3 pb-4">
        {isOpen && credits !== null && (
          <Link href={`/${locale}/pricing`} className="block rounded-[20px] bg-surface px-4 py-3.5 transition-colors duration-150 hover:bg-surface-raised">
            <div className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className="text-ink-muted">{t("searchesLeft")}</span>
              <span className="tabular-nums text-ink">{credits}<span className="text-ink-faint">/{limit}</span></span>
            </div>
            <SearchMeter left={credits} limit={limit} />
            {bonusTokens > 0 && <p className="mt-2 text-xs text-accent-ink">{t("bonus", { count: bonusTokens })}</p>}
            {trialDaysLeft !== null && <p className="mt-2 text-xs text-ink-faint">{t("trialLeft", { count: trialDaysLeft })}</p>}
          </Link>
        )}
        <Link href={`/${locale}/settings`} aria-current={isNavActive(pathname, "/settings") ? "page" : undefined} title={!isOpen ? t("settings") : undefined} className={`flex h-12 items-center gap-3 rounded-full transition-colors duration-150 ${isOpen ? "pl-1.5 pr-4" : "justify-center"} ${isNavActive(pathname, "/settings") ? "bg-surface-raised" : "hover:bg-surface"}`}>
          {user?.imageUrl ? <img src={user.imageUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" /> : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-raised text-sm text-ink">{(displayName || "·").charAt(0).toUpperCase()}</span>}
          {isOpen && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-ink">{displayName || t("settings")}</span>
              <span className="block text-xs text-ink-faint">{planLabel(plan)}{trialDaysLeft !== null ? ` · ${t("trial")}` : limits?.legacy ? ` · ${t("founder")}` : ""}</span>
            </span>
          )}
          {isOpen && <Settings2 className="h-4 w-4 shrink-0 text-ink-faint" strokeWidth={1.75} />}
        </Link>
      </div>
    </aside>
  );
}

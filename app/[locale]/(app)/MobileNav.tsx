"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Settings2 } from "lucide-react";
import { APP_NAV, isNavActive } from "./Sidebar";

export default function MobileNav() {
  const pathname = usePathname();
  const t = useTranslations("appNav");
  const locale = useLocale();
  const tabs = [...APP_NAV, { href: "/settings", key: "settings", icon: Settings2 } as const];

  return (
    <>
      <div className="h-[64px] shrink-0 md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }} />
      <nav className="fixed inset-x-0 bottom-0 z-50 bg-canvas/95 shadow-float md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }} aria-label={t("label")}>
        <div className="flex h-[64px] items-stretch px-2">
          {tabs.map(({ href, key, icon: Icon }) => {
            const active = isNavActive(pathname, href);
            return (
              <Link key={href} href={`/${locale}${href}`} prefetch={true} aria-current={active ? "page" : undefined} className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-1 transition-colors duration-150 active:opacity-70 ${active ? "text-ink" : "text-ink-faint"}`}>
                <span className={`inline-flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150 ${active ? "bg-surface-raised" : ""}`}>
                  <Icon className={`h-[18px] w-[18px] ${active ? "text-accent" : ""}`} strokeWidth={1.75} />
                </span>
                <span className="max-w-[4.5rem] truncate text-[11px]">{t(key)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

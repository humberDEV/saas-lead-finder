"use client";

import { Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { quoteSecondary } from "./quote-ui";

export function QuotePrint() {
  const t = useTranslations("quotes");
  return <button type="button" data-no-print className={quoteSecondary} onClick={() => window.print()}>
    <Printer size={17} aria-hidden />{t("print")}
  </button>;
}

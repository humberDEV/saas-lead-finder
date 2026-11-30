"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslations } from "next-intl";
import { btn } from "@/components/app/buttons";
import { quoteInput } from "@/components/quotes/quote-ui";

/** How to use Huntly from Claude or ChatGPT (remote MCP connector). */
export function AssistantSettings() {
  const t = useTranslations("assistants");
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState("https://tryhuntly.com/mcp");
  useEffect(() => setUrl(`${window.location.origin}/mcp`), []);
  const steps = t.raw("steps") as string[];

  async function copy() {
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="mt-4 space-y-5">
      <p className="max-w-xl text-[15px] leading-relaxed text-ink-muted">{t("intro")}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="mcp-url">{t("urlLabel")}</label>
        <input id="mcp-url" readOnly value={url} onFocus={(event) => event.target.select()} className={`${quoteInput} !rounded-full px-5 text-sm`} />
        <button type="button" onClick={copy} className={btn("primary")}>
          {copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{t(copied ? "copied" : "copy")}
        </button>
      </div>
      <ol className="space-y-2 text-[15px] text-ink">
        {steps.map((step, index) => (
          <li key={index} className="flex gap-3"><span className="tabular-nums text-accent-ink">{index + 1}</span><span>{step}</span></li>
        ))}
      </ol>
      <p className="max-w-xl text-sm leading-relaxed text-ink-muted">{t("chatgpt")}</p>
    </div>
  );
}

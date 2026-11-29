import { getTranslations } from "next-intl/server";
import { Check } from "lucide-react";
import InView from "./InView";
import SectionEdge from "./SectionEdge";
import ChatDemo, { type ChatCopy } from "./ChatDemo";

/**
 * The star feature: Huntly driven from ChatGPT or Claude, on the purple field.
 * The chat window carries the section; copy stays to a headline, a line and three bullets.
 */
export default async function ChatSection() {
  const t = await getTranslations("landing.v2.chat");
  const bullets = t.raw("bullets") as string[];
  const copy: ChatCopy = {
    assistants: t.raw("assistants") as string[],
    placeholder: t("placeholder"),
    prompts: t.raw("prompts") as ChatCopy["prompts"],
  };

  return (
    <section id="chat" aria-labelledby="chat-title" className="huntly-grain relative overflow-hidden bg-field font-display text-field-ink">
      <SectionEdge side="top" direction="right" className="text-canvas" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 pb-28 pt-28 sm:px-6 md:pb-40 md:pt-36 lg:grid-cols-[0.85fr_1.15fr] lg:grid-rows-[auto_auto] lg:gap-x-14 lg:gap-y-8">
        <div className="lg:self-end">
          <h2 id="chat-title" className="text-balance text-[clamp(2.25rem,4.8vw,3.75rem)] !font-medium leading-[1.02] tracking-[-0.035em]">
            {t("title")}
          </h2>
          <p className="mt-5 max-w-md text-[17px] leading-relaxed text-field-muted">{t("subtitle")}</p>
        </div>

        <InView as="ul" className="order-last space-y-3 lg:order-none lg:col-start-1 lg:row-start-2 lg:self-start">
            {bullets.map((b, i) => (
              <li
                key={b}
                className="flex items-center gap-3 text-[17px] transition-[opacity,transform] duration-300 ease-out group-data-[inview=false]:-translate-x-3 group-data-[inview=false]:opacity-0"
                style={{ transitionDelay: `${120 + i * 80}ms` }}
              >
                <Check className="h-5 w-5 shrink-0 text-field-muted" strokeWidth={2} aria-hidden />
                {b}
              </li>
            ))}
        </InView>

        {/* Clip-open entrance: the window unfolds from its centre. */}
        <InView
          threshold={0.2}
          className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center rounded-[32px] shadow-soft-lg transition-[opacity,transform] duration-300 ease-out hover:-translate-y-1 data-[inview=false]:opacity-0"
        >
          <div className="rounded-[32px] transition-[clip-path] duration-300 ease-out [clip-path:inset(0_round_32px)] group-data-[inview=false]:[clip-path:inset(10%_6%_24%_6%_round_32px)]">
            <ChatDemo copy={copy} />
          </div>
        </InView>
      </div>
      <SectionEdge side="bottom" direction="left" className="text-canvas" />
    </section>
  );
}

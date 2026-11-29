import { getTranslations } from "next-intl/server";
import InView from "./InView";
import { AppWindow, Megaphone, MessageCircleHeart, Store, type LucideIcon } from "lucide-react";

const ICONS: { Icon: LucideIcon; tone: string }[] = [
  { Icon: AppWindow, tone: "text-accent" },
  { Icon: MessageCircleHeart, tone: "text-danger" },
  { Icon: Megaphone, tone: "text-caution" },
  { Icon: Store, tone: "text-success" },
];

/** Who Huntly is for: four sellers, each with its app icon; icons pop in one after another. */
export default async function Audience() {
  const t = await getTranslations("landing.v2.audience");
  const items = t.raw("items") as { title: string; desc: string }[];

  return (
    <section id="para-quien" aria-labelledby="audience-title" className="bg-canvas font-display text-ink">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
        <div className="mx-auto max-w-2xl text-center">
          <h2 id="audience-title" className="text-balance text-[clamp(2rem,4.4vw,3.5rem)] !font-medium leading-[1.05] tracking-[-0.03em]">
            {t("title")}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-pretty text-[17px] leading-relaxed text-ink-muted">{t("subtitle")}</p>
        </div>

        <InView as="ul" threshold={0.3} className="mt-14 grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item, i) => (
            <li key={item.title}>
              <div className="group/item flex h-full gap-5 rounded-[28px] p-5 transition-[background-color,box-shadow,transform] duration-200 ease-out hover:-translate-y-1 hover:bg-surface hover:shadow-soft sm:flex-col sm:items-center sm:p-6 sm:text-center">
                {(() => {
                  const { Icon, tone } = ICONS[i];
                  return (
                    <span
                      className="shrink-0 transition-[opacity,transform] duration-300 ease-out group-data-[inview=false]:-rotate-12 group-data-[inview=false]:scale-50 group-data-[inview=false]:opacity-0"
                      style={{ transitionDelay: `${i * 90}ms` }}
                    >
                      <Icon
                        aria-hidden
                        strokeWidth={1.5}
                        className={`h-12 w-12 transition-transform duration-200 ease-out group-hover/item:-rotate-6 group-hover/item:scale-110 sm:h-14 sm:w-14 ${tone}`}
                      />
                    </span>
                  );
                })()}
                <div>
                  <h3 className="text-[21px] font-medium leading-tight tracking-[-0.01em]">{item.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{item.desc}</p>
                </div>
              </div>
            </li>
          ))}
        </InView>
      </div>
    </section>
  );
}

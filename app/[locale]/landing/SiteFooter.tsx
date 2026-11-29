import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

/** Quiet footer on the canvas: brand line and real internal links. */
export default async function SiteFooter() {
  const t = await getTranslations("landing.v2.footer");
  const locale = await getLocale();

  const cols: { title: string; links: { label: string; href: string }[] }[] = [
    {
      title: t("product"),
      links: [
        { label: t("howItWorks"), href: "#como-funciona" },
        { label: t("chat"), href: "#chat" },
        { label: t("pricing"), href: "#precios" },
        { label: t("faq"), href: "#faq" },
      ],
    },
    {
      title: t("forWho"),
      links: [
        { label: t("freelancers"), href: `/${locale}/para-freelancers` },
        { label: t("agencies"), href: `/${locale}/para-agencias` },
      ],
    },
    {
      title: t("resources"),
      links: [
        { label: t("guide"), href: `/${locale}/blog/conseguir-clientes-web` },
        { label: t("contact"), href: "mailto:huntly@outlook.es" },
      ],
    },
  ];

  return (
    <footer className="bg-canvas font-display text-ink">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1.2fr_2fr]">
        <div>
          <p className="text-[26px] font-medium tracking-[-0.02em]">
            Hunt<span className="text-accent">ly</span>
          </p>
          <p className="mt-3 max-w-xs text-[15px] leading-relaxed text-ink-muted">{t("tagline")}</p>
        </div>
        <nav aria-label={t("product")} className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {cols.map((c) => (
            <div key={c.title}>
              <p className="text-sm text-ink-faint">{c.title}</p>
              <ul className="mt-4 space-y-3">
                {c.links.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={l.href}
                      className="text-[15px] text-ink-muted underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-10 text-sm text-ink-faint sm:px-6">
        © {new Date().getFullYear()} Huntly. {t("rights")}
      </div>
    </footer>
  );
}

import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { PAID_PLANS, PLANS } from "@/lib/plans";
import Hero from "./landing/Hero";
import Compare from "./landing/Compare";
import HowItWorks from "./landing/HowItWorks";
import ChatSection from "./landing/ChatSection";
import Audience from "./landing/Audience";
import SellSection from "./landing/SellSection";
import Niches from "./landing/Niches";
import Pricing from "./landing/Pricing";
import Faq, { type FaqItem } from "./landing/Faq";
import FinalCta from "./landing/FinalCta";
import SiteFooter from "./landing/SiteFooter";

const BASE = "https://tryhuntly.com";

export default async function LandingPage() {
  // Requests outside the middleware (e.g. /favicon.ico falling into [locale]) have no Clerk context.
  const { userId } = await auth().catch(() => ({ userId: null }));
  if (userId) redirect("/dashboard");

  const locale = await getLocale();
  const tMeta = await getTranslations("metadata");
  const tPlans = await getTranslations("appPricing.plans");
  const faqs = (await getTranslations("landing.v2.faq")).raw("items") as FaqItem[];

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Huntly",
      url: `${BASE}/${locale}`,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: locale,
      description: tMeta("description"),
      offers: PAID_PLANS.map((key) => ({
        "@type": "Offer",
        name: `Huntly ${PLANS[key].displayName}`,
        price: String(PLANS[key].priceMonthly),
        priceCurrency: "USD",
        description: tPlans(`${key}.desc`),
        priceSpecification: { "@type": "UnitPriceSpecification", price: String(PLANS[key].priceMonthly), priceCurrency: "USD", unitCode: "MON" },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Huntly",
      url: BASE,
      logo: `${BASE}/icon.png`,
      email: "huntly@outlook.es",
    },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas font-display text-ink antialiased [color-scheme:light] dark:[color-scheme:dark] selection:bg-accent/25">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <Hero />
      <main>
        <Compare />
        <HowItWorks />
        <ChatSection />
        <Audience />
        <SellSection />
        <Niches />
        <Pricing />
        <Faq />
        <FinalCta />
      </main>
      <SiteFooter />
    </div>
  );
}

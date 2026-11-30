import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ClerkProvider } from "@clerk/nextjs";
import { clerkModalAppearance } from "@/lib/clerk-appearance";
import { clerkLocalization } from "@/lib/clerk-appearance";
import { routing } from "@/i18n/routing";
import type { Metadata } from "next";
import { DM_Sans, IBM_Plex_Mono, Onest } from "next/font/google";
import Script from "next/script";
import { Suspense } from "react";
import CookieBanner from "@/components/CookieBanner";
import { UTMTracker } from "@/components/UTMTracker";
import { MinilyticsAnalytics } from "@/components/MinilyticsAnalytics";
import "./globals.css";
import "leaflet/dist/leaflet.css";
import "maplibre-gl/dist/maplibre-gl.css";

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-dm-sans" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono" });
const onest = Onest({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-onest" });

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "metadata" });

  const BASE = "https://tryhuntly.com";

  return {
    title: t("title"),
    description: t("description"),
    keywords: t("keywords"),
    metadataBase: new URL(BASE),
    alternates: {
      canonical: `${BASE}/${locale}`,
      languages: {
        "en": `${BASE}/en`,
        "es": `${BASE}/es`,
        "x-default": `${BASE}/en`,
      },
    },
    icons: {
      icon: "/icon.png",
      shortcut: "/icon.png",
      apple: "/icon.png",
    },
    openGraph: {
      title: t("ogTitle"),
      description: t("ogDescription"),
      url: `${BASE}/${locale}`,
      images: [{ url: "/og-image.png", width: 1200, height: 630 }],
      type: "website",
      siteName: "Huntly",
      locale: locale === "es" ? "es_ES" : "en_US",
    },
    twitter: {
      card: "summary_large_image",
      title: t("ogTitle"),
      description: t("ogDescription"),
      images: ["/og-image.png"],
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  if (!routing.locales.includes(locale as any)) {
    notFound();
  }

  const messages = await getMessages();

  const quoteDocument = (await headers()).get("x-huntly-quote-document") === "1";
  const document = (
      <html lang={locale} suppressHydrationWarning>
        <head>
          {/* Apply a saved theme before first paint (no flash). */}
          <script
            dangerouslySetInnerHTML={{
              __html: `try{var t=localStorage.getItem("huntly-theme");if(t==="light"||t==="dark")document.documentElement.classList.add(t)}catch(e){}`,
            }}
          />
          {!quoteDocument && <>
          <Script
            src="https://datafa.st/js/script.js"
            data-website-id="dfid_S2WbyZq6Y63XY9wjb98h4"
            data-domain="tryhuntly.com"
            strategy="afterInteractive"
          />
          <Script
            async
            src="https://www.googletagmanager.com/gtag/js?id=AW-18141614708"
            strategy="beforeInteractive"
          />
          <Script id="google-ads-init" strategy="beforeInteractive">{`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('consent', 'default', {
              ad_storage: 'denied',
              ad_user_data: 'denied',
              ad_personalization: 'denied',
              analytics_storage: 'denied'
            });
            gtag('js', new Date());
            gtag('config', 'AW-18141614708');
          `}</Script>
          </>}
        </head>
        <body
          className={`${dmSans.className} ${plexMono.variable} ${onest.variable} min-h-screen ${quoteDocument ? "bg-canvas text-ink" : "bg-[#08090b] text-slate-100 selection:bg-violet-500/30"}`}
        >
          <NextIntlClientProvider messages={messages}>
            {!quoteDocument && <>
            <MinilyticsAnalytics />
            <Suspense fallback={null}>
              <UTMTracker />
            </Suspense>
            </>}
            {children}
            {!quoteDocument && <CookieBanner />}
          </NextIntlClientProvider>
        </body>
      </html>
  );
  return quoteDocument ? document : (
    <ClerkProvider
      appearance={clerkModalAppearance}
      localization={clerkLocalization(locale)}
      signInUrl={`/${locale}/sign-in`}
      signUpUrl={`/${locale}/sign-up`}
      signInFallbackRedirectUrl="/start"
      signUpFallbackRedirectUrl="/start"
    >
      {document}
    </ClerkProvider>
  );
}

"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";

const origin = process.env.NEXT_PUBLIC_MINILYTICS_URL;
const site = process.env.NEXT_PUBLIC_MINILYTICS_SITE_ID;
const enabled = process.env.NEXT_PUBLIC_MINILYTICS_ENABLED === "true";
const hostname = process.env.NEXT_PUBLIC_MINILYTICS_HOSTNAME || "tryhuntly.com";

/** The native tracker owns SPA pageviews; never send another manual pageview here. */
export function MinilyticsAnalytics() {
  const [consented, setConsented] = useState(false);
  const [ready, setReady] = useState(false);
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;
  const name = user?.fullName || user?.username || undefined;

  useEffect(() => {
    if (!enabled || !origin || !site) return;
    const check = () => {
      try {
        const host = window.location.hostname;
        const allowed = host === hostname || host.endsWith(`.${hostname}`);
        const granted = allowed && localStorage.getItem("cookie_consent") === "granted";
        document.cookie = `huntly_analytics_consent=${granted ? "granted" : "denied"}; path=/; max-age=31536000; SameSite=Lax${window.location.protocol === "https:" ? "; Secure" : ""}`;
        setConsented(granted);
      } catch { setConsented(false); }
    };
    check();
    window.addEventListener("storage", check);
    window.addEventListener("huntly:cookie-consent", check);
    return () => {
      window.removeEventListener("storage", check);
      window.removeEventListener("huntly:cookie-consent", check);
    };
  }, []);

  useEffect(() => {
    if (ready && consented && user?.id) {
      window.minilytics?.("identify", { user_id: user.id, email, name });
    }
  }, [ready, consented, user?.id, email, name]);

  if (!enabled || !origin || !site || !consented) return null;
  return <Script
    id="huntly-minilytics"
    src={`${origin.replace(/\/$/, "")}/js/script.js?v=huntly-consent-1`}
    data-website-id={site}
    data-domain={hostname}
    data-consent-key="cookie_consent"
    defer
    strategy="afterInteractive"
    onReady={() => setReady(true)}
  />;
}

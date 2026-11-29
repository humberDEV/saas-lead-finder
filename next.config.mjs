import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allows production checks while a local dev server uses the default .next.
  distDir: process.env.HUNTLY_NEXT_DIST_DIR ?? ".next",
  async redirects() {
    return [
      // Demos were retired: old links sent to businesses land on the home page.
      { source: "/:locale(es|en)/demo/:slug*", destination: "/:locale", permanent: false },
      { source: "/demo/:slug*", destination: "/", permanent: false },
      {
      source: "/datafaster",
      destination: "https://huntly-minilytics.huntly-hga.workers.dev/site/3x1h351q2p5n4y2d",
      permanent: false,
    },
    ];
  },
};

export default withNextIntl(nextConfig);

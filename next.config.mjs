import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Allows production checks while a local dev server uses the default .next.
  distDir: process.env.HUNTLY_NEXT_DIST_DIR ?? ".next",
  // This project is its own root (worktrees also see the parent lockfile).
  outputFileTracingRoot: dirname(fileURLToPath(import.meta.url)),
  // App sections render their data on the client, so a visited section can be shown again
  // straight from the router cache instead of asking the server on every tab change.
  experimental: { staleTimes: { dynamic: 180, static: 300 } },
  // Browsers ask for /favicon.ico; without this it falls into [locale] and renders a 404 page.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/icon.png" }];
  },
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

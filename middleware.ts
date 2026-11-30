import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest, type NextFetchEvent } from "next/server";
import { routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);
const publicQuoteIntl = createMiddleware({ ...routing, alternateLinks: false });

const isProtectedRoute = createRouteMatcher([
  "/:locale/dashboard(.*)",
  "/:locale/search(.*)",
  "/:locale/crm(.*)",
  "/:locale/pipeline(.*)",
  "/:locale/quotes(.*)",
  "/:locale/quote-print(.*)",
  "/:locale/settings(.*)",
  "/:locale/start(.*)",
  "/:locale/checkout(.*)",
  "/:locale/pricing(.*)",
  "/:locale/history(.*)",
  "/:locale/join(.*)",
  "/api/leads(.*)",
  "/api/credits(.*)",
  "/api/stats(.*)",
  // Rutas que gastan Google: también comprueban sesión dentro (defensa en profundidad)
  "/api/search(.*)",
  "/api/autocomplete(.*)",
]);

const privateMiddleware = clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) await auth.protect();
  if (/^\/(?:es\/|en\/)?quote-print\//.test(req.nextUrl.pathname)) req.headers.set("x-huntly-quote-document", "1");

  // Don't apply intl middleware to API routes or admin
  if (
    req.nextUrl.pathname.startsWith("/api") ||
    req.nextUrl.pathname.startsWith("/admin")
  ) {
    return;
  }

  return intlMiddleware(req);
}, { signInUrl: "/sign-in", signUpUrl: "/sign-up" });

export default function middleware(request: NextRequest, event: NextFetchEvent) {
  // MCP endpoint and its OAuth metadata verify tokens themselves (@clerk/mcp-tools):
  // no locale redirect and no sign-in redirect, so clients get the 401 challenge.
  if (request.nextUrl.pathname === "/mcp" || request.nextUrl.pathname.startsWith("/.well-known/")) return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/api/public/quotes/")) return NextResponse.next();
  if (/^\/(?:es\/|en\/)?p\//.test(request.nextUrl.pathname)) {
    request.headers.set("x-huntly-quote-document", "1");
    const response = publicQuoteIntl(request);
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  return privateMiddleware(request, event);
}
export const config = {
  matcher: [
    "/((?!.*\\..*|_next|api/stripe/webhook).*)",
    "/",
    "/(api(?!/stripe/webhook)|trpc)(.*)",
  ],
};

import "server-only";

import { auth } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { isQuoteSchemaMissing } from "@/lib/db";
import { hasAppAccess } from "@/lib/plans";
import { getAccount } from "@/lib/team";
import { DEFAULT_BUSINESS, type BusinessProfile } from "./model";

export async function quoteOwner() {
  const { userId } = await auth();
  if (!userId) return null;
  const user = await getAccount(userId).then((a) => a.account);
  return hasAppAccess(user) ? user : null;
}

export function defaultBusiness(currency: string, country?: string | null): BusinessProfile {
  return {
    ...DEFAULT_BUSINESS,
    currency,
    taxRate: country === "ES" || (!country && currency === "EUR") ? 21 : country === "MX" || currency === "MXN" ? 16 : 0,
  };
}

export function quoteError(error: unknown) {
  if (isQuoteSchemaMissing(error)) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  const code = (error as { message?: string } | null)?.message;
  switch (code) {
    case "not_found":
    case "lead_not_found":
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    case "conflict":
    case "locked":
      return NextResponse.json({ error: code }, { status: 409 });
    case "invalid":
    case "invalid_logo":
      return NextResponse.json({ error: code }, { status: 400 });
    case "lead_cap":
      return NextResponse.json({ error: code }, { status: 403 });
    default:
      // Do not log request content or public quote tokens.
      console.error("[quotes] request failed", (error as { code?: string } | null)?.code);
      return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

export function quoteAccessDenied() {
  return NextResponse.json({ error: "unauthorized" }, { status: 403 });
}

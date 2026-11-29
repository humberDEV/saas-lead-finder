import { NextResponse } from "next/server";
import { db, isQuoteSchemaMissing } from "@/lib/db";
import { UUID_RE } from "@/lib/quotes/model";
import { quoteAccessDenied, quoteError, quoteOwner } from "@/lib/quotes/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await quoteOwner();
    if (!user) return quoteAccessDenied();
    const surface = new URL(request.url).searchParams.get("surface") === "clients" ? "clients" : "today";
    return NextResponse.json(await db.quote.pendingAcceptances(user.id, surface));
  } catch (error) {
    if (isQuoteSchemaMissing(error)) return NextResponse.json([]);
    return quoteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await quoteOwner();
    if (!user) return quoteAccessDenied();
    const body = await request.json().catch(() => null);
    if (!Array.isArray(body?.ids) || !body.ids.length || body.ids.length > 30 ||
      !body.ids.every((id: unknown) => typeof id === "string" && UUID_RE.test(id))) throw new Error("invalid");
    return NextResponse.json({ count: await db.quote.acknowledge(user.id, body.ids, body.surface === "clients" ? "clients" : "today") });
  } catch (error) {
    return quoteError(error);
  }
}

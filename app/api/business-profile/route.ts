import { NextResponse } from "next/server";
import { currencyFromHeaders } from "@/lib/currency";
import { db } from "@/lib/db";
import { parseBusiness } from "@/lib/quotes/model";
import { defaultBusiness, quoteAccessDenied, quoteError, quoteOwner } from "@/lib/quotes/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await quoteOwner();
    if (!user) return quoteAccessDenied();
    const defaults = defaultBusiness(currencyFromHeaders(request.headers), request.headers.get("x-vercel-ip-country") ?? request.headers.get("cf-ipcountry"));
    return NextResponse.json({ profile: await db.businessProfile.get(user.id) ?? defaults });
  } catch (error) {
    return quoteError(error);
  }
}

async function validateLogo(logo: File) {
  if (logo.size > 2 * 1024 * 1024) throw new Error("invalid_logo");
  const bytes = Buffer.from(await logo.slice(0, 12).arrayBuffer());
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  const webp = bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!((logo.type === "image/png" && png) || (logo.type === "image/jpeg" && jpeg) || (logo.type === "image/webp" && webp))) {
    throw new Error("invalid_logo");
  }
}

export async function PUT(request: Request) {
  try {
    const user = await quoteOwner();
    if (!user) return quoteAccessDenied();
    const size = Number(request.headers.get("content-length"));
    if (size > 2 * 1024 * 1024 + 64 * 1024) throw new Error("invalid_logo");
    const form = await request.formData().catch(() => { throw new Error("invalid"); });
    const raw = form.get("profile");
    if (typeof raw !== "string") throw new Error("invalid");
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { throw new Error("invalid"); }
    const profile = parseBusiness(parsed);
    const logo = form.get("logo");
    if (typeof logo === "string") throw new Error("invalid_logo");
    if (logo) await validateLogo(logo);
    return NextResponse.json({ profile: await db.businessProfile.save(user.id, profile, logo) });
  } catch (error) {
    return quoteError(error);
  }
}

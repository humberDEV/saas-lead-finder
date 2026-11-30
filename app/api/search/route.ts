import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { getAccount } from "@/lib/team";
import { cleanQueryText, getClientIp } from "@/lib/rate-limit";
import { runSearch } from "@/lib/search-run";

export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const niche = cleanQueryText(searchParams.get("niche"));
  const city = cleanQueryText(searchParams.get("city"));
  const locale = searchParams.get("locale") === "en" ? "en" : "es";

  if (!niche || !city) {
    return NextResponse.json(
      { error: "Niche and city are required (2-80 characters)" },
      { status: 400 }
    );
  }

  let account;
  try {
    account = await getAccount(userId);
  } catch {
    return NextResponse.json({ error: "Error al obtener el usuario." }, { status: 500 });
  }

  const result = await runSearch({ ...account, niche, city, locale, ip: getClientIp(request) });
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status, ...(result.status === 429 ? { headers: { "Retry-After": "60" } } : {}) });
  }
  const { ok: _ok, ...payload } = result;
  void _ok;
  return NextResponse.json(payload);
}

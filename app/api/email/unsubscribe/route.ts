import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import { verifyUnsubscribe } from "@/lib/email-links";

/** One click from the email footer turns the morning email off. Settings turns it back on. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("u") ?? "";
  const sig = url.searchParams.get("s") ?? "";
  if (!userId || !verifyUnsubscribe(userId, sig)) return new NextResponse("Enlace no válido.", { status: 400 });
  await supabase.from("users").update({ email_digest: false }).eq("id", userId);
  return new NextResponse(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Huntly</title>
<body style="font-family:system-ui,sans-serif;background:#0e0d13;color:#f0eef6;display:grid;place-items:center;min-height:100vh;margin:0">
<div style="max-width:420px;padding:24px;text-align:center"><p style="font-size:20px;margin:0 0 8px">Listo, no te lo mandamos más.</p>
<p style="color:#aca7be;margin:0">Puedes volver a activarlo cuando quieras en Ajustes.</p></div></body>`,
    { headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

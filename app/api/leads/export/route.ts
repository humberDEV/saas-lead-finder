import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { getAccount } from "@/lib/team";
import { limitsForUser } from "@/lib/plans";
import { trackEvent } from "@/lib/events";

function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  // Neutralise spreadsheet formulas (CSV injection).
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** GET: all saved leads as CSV (Pro). */
export async function GET() {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });
  const user = await getAccount(userId).then((a) => a.account);
  if (!limitsForUser(user).proCrm) {
    await trackEvent(user.id, "pro_feature_attempted", { feature: "export", plan: user.plan, via: "api" });
    return NextResponse.json({ error: "pro_required", feature: "export" }, { status: 403 });
  }

  const leads = await db.savedLead.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
  const header = [
    "name", "address", "phone", "status", "score", "label", "has_website", "website", "rating", "reviews",
    "deal_value", "deal_currency", "next_follow_up_at", "last_activity_at", "notes", "created_at",
  ];
  const rows = leads.map((lead) => [
    lead!.name, lead!.address, lead!.phone, lead!.status, lead!.score, lead!.scoreLabel, lead!.hasWebsite ? "yes" : "no",
    lead!.website, lead!.rating, lead!.reviewCount, lead!.dealValue, lead!.dealCurrency, lead!.nextFollowUpAt,
    lead!.lastActivityAt, lead!.notes, lead!.createdAt,
  ].map(cell).join(","));
  const csv = "﻿" + [header.join(","), ...rows].join("\r\n");

  await trackEvent(user.id, "crm_exported", { plan: user.plan, rows: leads.length });

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="huntly-leads-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}

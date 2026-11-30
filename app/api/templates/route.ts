import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { db } from "@/lib/db";
import { getAccount } from "@/lib/team";
import { limitsForUser } from "@/lib/plans";
import { trackEvent } from "@/lib/events";

const MAX_TEMPLATES = 30;

async function proUser() {
  const { userId } = await auth();
  if (!userId) return { error: new NextResponse("Unauthorized", { status: 401 }) };
  const user = await getAccount(userId).then((a) => a.account);
  if (!limitsForUser(user).proCrm) {
    return { user, error: NextResponse.json({ error: "pro_required", feature: "templates" }, { status: 403 }) };
  }
  return { user };
}

function clean(body: { name?: unknown; body?: unknown }) {
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  const text = typeof body.body === "string" ? body.body.trim().slice(0, 2000) : "";
  return name && text ? { name, body: text } : null;
}

/** Message templates. `{nombre}` and `{ciudad}` are filled in per lead on the client. */
export async function GET() {
  const { user, error } = await proUser();
  if (error) return error;
  return NextResponse.json(await db.messageTemplate.findMany(user.id));
}

export async function POST(req: Request) {
  const { user, error } = await proUser();
  if (error) {
    if (user) await trackEvent(user.id, "pro_feature_attempted", { feature: "templates", plan: user.plan, via: "api" });
    return error;
  }
  const data = clean(await req.json());
  if (!data) return NextResponse.json({ error: "invalid_template" }, { status: 400 });
  const existing = await db.messageTemplate.findMany(user.id);
  if (existing.length >= MAX_TEMPLATES) return NextResponse.json({ error: "too_many" }, { status: 400 });
  const template = await db.messageTemplate.create({ userId: user.id, ...data });
  await trackEvent(user.id, "template_created", { plan: user.plan });
  return NextResponse.json(template);
}

export async function PATCH(req: Request) {
  const { user, error } = await proUser();
  if (error) return error;
  const body = await req.json();
  const data = clean(body);
  if (!data || typeof body.id !== "string") return NextResponse.json({ error: "invalid_template" }, { status: 400 });
  return NextResponse.json(await db.messageTemplate.update({ id: body.id, userId: user.id, ...data }));
}

export async function DELETE(req: Request) {
  const { user, error } = await proUser();
  if (error) return error;
  const { id } = await req.json();
  if (typeof id !== "string") return NextResponse.json({ error: "id required" }, { status: 400 });
  await db.messageTemplate.delete({ id, userId: user.id });
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { getOrCreateUser } from "@/lib/tokens";
import { getAccount } from "@/lib/team";
import { db } from "@/lib/db";
import { trackEvent } from "@/lib/events";
import { appSession } from "@/lib/app-session";
import { isTimezone } from "@/lib/streak";

export async function GET(request: Request) {
  const { userId } = await auth();
  if (!userId) return new NextResponse("Unauthorized", { status: 401 });

  try {
    const user = await getOrCreateUser(userId);
    // Fetch the Clerk profile only when old rows still lack contact details.
    if (!user.email || !user.name) {
      const profile = await currentUser();
      const email = profile?.emailAddresses?.[0]?.emailAddress;
      const name = [profile?.firstName, profile?.lastName].filter(Boolean).join(" ");
      const patch = {
        ...(!user.email && email ? { email } : {}),
        ...(!user.name && name ? { name } : {}),
      };
      if (Object.keys(patch).length) {
        await db.user.update({ where: { clerkId: userId }, data: patch });
        Object.assign(user, patch);
      }
    }

    // Remember the browser's timezone (morning email time, streak days).
    const tz = request.headers.get("x-timezone");
    if (isTimezone(tz) && tz !== user.timezone) await db.user.setPrefs(userId, { timezone: tz });

    // Opening a settings section or refreshing credits is not another login.
    if (!user.lastLoginAt || Date.now() - new Date(user.lastLoginAt).getTime() > 60 * 60 * 1000) {
      await db.user.update({ where: { clerkId: userId }, data: { last_login_at: new Date().toISOString() } }).catch(() => {});
      await trackEvent(user.id, "user_logged_in").catch(() => {});
    }
    const { account, role } = await getAccount(userId);
    return NextResponse.json(appSession(role === "member" ? account : user, request.headers, user, role));
  } catch {
    return NextResponse.json({ error: "credits_failed" }, { status: 503 });
  }
}

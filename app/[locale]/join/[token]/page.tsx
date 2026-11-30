import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { isTeamSchemaMissing } from "@/lib/db";
import { checkTeamInvite, type InviteCheck } from "@/lib/team";
import { getOrCreateUser } from "@/lib/tokens";
import JoinTeam from "./JoinTeam";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Huntly" }, robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Invite link for an Agency team: shows whose team it is and lets the person join. */
export default async function JoinPage(props: { params: Promise<{ token: string; locale: string }> }) {
  const params = await props.params;
  const { userId } = await auth();
  if (!userId) redirect(`/${params.locale}/sign-in?redirect_url=${encodeURIComponent(`/${params.locale}/join/${params.token}`)}`);
  const t = await getTranslations("team.join");
  const user = await getOrCreateUser(userId);
  const check: InviteCheck = await checkTeamInvite(params.token, user).catch((error): InviteCheck => {
    if (isTeamSchemaMissing(error)) return { ok: false, reason: "not_found" };
    throw error;
  });
  const ownerName = check.owner?.name ?? check.owner?.email ?? null;

  return (
    <div className="huntly-portal flex min-h-dvh items-center justify-center px-4 py-12">
      <main className="w-full max-w-md rounded-[28px] bg-surface p-8 text-center shadow-float ring-1 ring-line/60">
        <p className="font-display text-[19px] font-medium tracking-[-0.02em] text-ink">Hunt<span className="text-accent">ly</span></p>
        {check.ok ? (
          <>
            <h1 className="mt-6 font-display text-2xl font-medium text-ink">{t("title", { name: ownerName ?? "" })}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{t("body")}</p>
            <JoinTeam token={params.token} locale={params.locale} />
          </>
        ) : (
          <>
            <h1 className="mt-6 font-display text-2xl font-medium text-ink">{t(`errors.${check.reason}.title`)}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">{t(`errors.${check.reason}.body`, { name: ownerName ?? "" })}</p>
            <a href={`/${params.locale}/dashboard`} className="mt-6 inline-flex h-12 items-center rounded-full bg-surface-raised px-6 text-[15px] font-medium text-ink transition-colors duration-150 hover:bg-line">{t("goToApp")}</a>
          </>
        )}
      </main>
    </div>
  );
}

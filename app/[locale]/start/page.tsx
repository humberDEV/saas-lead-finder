import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { getAccount } from "@/lib/team";
import { db } from "@/lib/db";
import { hasAppAccess } from "@/lib/plans";
import StartClient from "./StartClient";

/**
 * The only door into the app: pick a plan, add a card, 7 days free.
 * People with an active plan or trial go straight to Hoy.
 */
export default async function StartPage(
  props: { searchParams: Promise<{ activated?: string; session_id?: string }> }
) {
  const searchParams = await props.searchParams;
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const { account, actor: user } = await getAccount(userId);
  const activating = searchParams.activated === "1" && typeof searchParams.session_id === "string";
  if (hasAppAccess(account) && !activating) redirect("/dashboard");

  return (
    <StartClient
      sessionId={activating ? searchParams.session_id! : null}
      trialEligible={!user.trialUsedAt && !user.stripeSubscriptionId}
      savedLeads={await db.savedLead.countOpen(user.id).catch(() => 0)}
    />
  );
}

import { headers } from "next/headers";
import { appSession } from "@/lib/app-session";
import { LeadsProvider } from "@/hooks/useLeads";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { getAccount } from "@/lib/team";
import { hasAppAccess } from "@/lib/plans";
import { SidebarProvider } from "./SidebarContext";
import AppShell from "./AppShell";

/** The app is for subscribers and people on their 7-day trial; everyone else goes to /start. */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in");
  const { account, actor, role } = await getAccount(userId);
  if (!hasAppAccess(account)) redirect("/start");

  return (
    <SidebarProvider initial={appSession(account, await headers(), actor, role)}>
      <LeadsProvider><AppShell>{children}</AppShell></LeadsProvider>
    </SidebarProvider>
  );
}

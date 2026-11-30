"use client";

import { useState, useEffect } from "react";
import Sidebar from "./Sidebar";
import MobileNav from "./MobileNav";
import MobileHeader from "./MobileHeader";
import { ReferralPromptGate } from "@/components/referral/ReferralPromptGate";
import { AssistantBubble } from "@/components/app/AssistantBubble";

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    if (window.innerWidth < 1024) setSidebarOpen(false);
  }, []);

  return (
    <div className="huntly-app huntly-portal flex h-dvh overflow-hidden">
      <div className="hidden shrink-0 md:block">
        <Sidebar isOpen={sidebarOpen} onToggle={() => setSidebarOpen((v) => !v)} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <MobileHeader />
        <div className="min-h-0 flex-1 overflow-hidden md:py-2 md:pr-2">
          <div className="h-full min-h-0 overflow-hidden bg-canvas md:rounded-[24px] md:ring-1 md:ring-line/70">
            {children}
          </div>
        </div>
        <MobileNav />
      </div>

      <ReferralPromptGate />
      <AssistantBubble />
    </div>
  );
}

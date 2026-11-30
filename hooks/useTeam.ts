"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { useSidebar } from "@/app/[locale]/(app)/SidebarContext";

export type TeamPerson = { id: string; name: string | null; email: string | null };

/** People in the signed-in person's Agency team (owner first), or [] without a team. */
export function useTeam() {
  const { sectionCache, teamRole } = useSidebar();
  const locale = useLocale();
  const cached = sectionCache.current.team as TeamPerson[] | undefined;
  const [people, setPeople] = useState<TeamPerson[]>(cached ?? []);
  useEffect(() => {
    if (!teamRole) return;
    fetch(`/api/team?locale=${locale}`, { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data?.available) return;
        const list: TeamPerson[] = [data.owner, ...data.members];
        sectionCache.current.team = list;
        setPeople(list);
      })
      .catch(() => {});
  }, [teamRole, locale, sectionCache]);
  return teamRole && people.length > 1 ? people : [];
}

export function personLabel(person: TeamPerson | undefined) {
  return person?.name || person?.email || "";
}

export function personInitial(person: TeamPerson | undefined) {
  return (personLabel(person) || "·").charAt(0).toUpperCase();
}

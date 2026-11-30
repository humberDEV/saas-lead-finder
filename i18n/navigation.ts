import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

/** Locale-aware Link and router: links go straight to /es/... or /en/... with no middleware redirect. */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);

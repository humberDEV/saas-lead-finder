import type { ComponentProps } from "react";
import type { ClerkProvider } from "@clerk/nextjs";
import { esES } from "@clerk/localizations";

type Appearance = NonNullable<ComponentProps<typeof ClerkProvider>["appearance"]>;

/**
 * Clerk derives shades from real colours, so these mirror the v2 dark tokens
 * in globals.css (.huntly-portal). Keep them in sync with that block.
 */
const T = {
  canvas: "#0e0d13",
  surface: "#16141e",
  raised: "#1e1c28",
  line: "#2e2b3c",
  ink: "#f0eef6",
  muted: "#aca7be",
  accent: "#9d84ff",
  onAccent: "#140c30",
  danger: "#fa6e6e",
  success: "#6ed296",
};

export const clerkAppearance: Appearance = {
  variables: {
    colorPrimary: T.accent,
    colorTextOnPrimaryBackground: T.onAccent,
    colorBackground: T.surface,
    colorInputBackground: T.canvas,
    colorInputText: T.ink,
    colorText: T.ink,
    colorTextSecondary: T.muted,
    colorNeutral: T.ink,
    colorDanger: T.danger,
    colorSuccess: T.success,
    borderRadius: "14px",
    fontFamily: "var(--font-dm-sans), system-ui, sans-serif",
    fontWeight: { normal: 400, medium: 500, bold: 500 },
  },
  elements: {
    rootBox: "w-full",
    card: "shadow-none border-0 bg-transparent",
    cardBox: "shadow-none border-0 bg-transparent w-full",
    headerTitle: "font-display text-[26px] font-medium tracking-[-0.02em]",
    headerSubtitle: "text-[15px]",
    socialButtonsBlockButton: "h-11 rounded-full border border-[#2e2b3c] bg-[#1e1c28] hover:bg-[#2e2b3c]",
    formButtonPrimary: "h-11 rounded-full text-[15px] font-medium normal-case shadow-none",
    formFieldInput: "h-11 rounded-full border-[#2e2b3c] px-5",
    footer: "bg-transparent",
    footerAction: "bg-transparent",
    dividerLine: "bg-[#2e2b3c]",
  },
};

/** For Clerk's modal (landing buttons): same palette, but the card keeps its surface. */
export const clerkModalAppearance: Appearance = {
  ...clerkAppearance,
  elements: { ...clerkAppearance.elements, card: "shadow-float", cardBox: "rounded-[28px]" },
};

type Localization = NonNullable<ComponentProps<typeof ClerkProvider>["localization"]>;

/**
 * Sign-in and sign-up are one screen: with Google or Apple, a new account is
 * created on the spot. The copy says so instead of "Sign in".
 */
export function clerkLocalization(locale: string): Localization {
  if (locale === "es") {
    return {
      ...esES,
      signIn: { ...esES.signIn, start: { ...esES.signIn?.start, title: "Entra en Huntly", subtitle: "Si aún no tienes cuenta, se crea al momento." } },
      signUp: { ...esES.signUp, start: { ...esES.signUp?.start, title: "Entra en Huntly", subtitle: "Tu cuenta se crea al momento." } },
    } as Localization;
  }
  return {
    signIn: { start: { title: "Sign in to Huntly", subtitle: "No account yet? One is created on the spot." } },
    signUp: { start: { title: "Sign in to Huntly", subtitle: "Your account is created on the spot." } },
  } as Localization;
}

import type { Config } from "tailwindcss";

const config: Config = {
  // Dark follows the system unless the visitor picked a theme (.light / .dark on <html>, see ThemeToggle).
  darkMode: [
    "variant",
    ["@media (prefers-color-scheme: dark) { &:not(:where(.light, .light *)) }", "&:where(.dark, .dark *)"],
  ],
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Huntly v2 semantic tokens (values in app/[locale]/globals.css, light + dark)
      colors: {
        canvas: "rgb(var(--c-canvas) / <alpha-value>)",
        surface: {
          DEFAULT: "rgb(var(--c-surface) / <alpha-value>)",
          raised: "rgb(var(--c-surface-raised) / <alpha-value>)",
        },
        line: "rgb(var(--c-line) / <alpha-value>)",
        ink: {
          DEFAULT: "rgb(var(--c-ink) / <alpha-value>)",
          muted: "rgb(var(--c-ink-muted) / <alpha-value>)",
          faint: "rgb(var(--c-ink-faint) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "rgb(var(--c-accent) / <alpha-value>)",
          hover: "rgb(var(--c-accent-hover) / <alpha-value>)",
          soft: "rgb(var(--c-accent-soft) / <alpha-value>)",
          ink: "rgb(var(--c-accent-ink) / <alpha-value>)",
        },
        "on-accent": "rgb(var(--c-on-accent) / <alpha-value>)",
        field: {
          DEFAULT: "rgb(var(--c-field) / <alpha-value>)",
          ink: "rgb(var(--c-on-field) / <alpha-value>)",
          muted: "rgb(var(--c-on-field-muted) / <alpha-value>)",
          accent: "rgb(var(--c-field-accent) / <alpha-value>)",
        },
        success: { DEFAULT: "rgb(var(--c-success) / <alpha-value>)", soft: "rgb(var(--c-success-soft) / <alpha-value>)" },
        warning: "rgb(var(--c-warning) / <alpha-value>)",
        caution: "rgb(var(--c-caution) / <alpha-value>)",
        danger: "rgb(var(--c-danger) / <alpha-value>)",
      },
      fontFamily: {
        display: ["var(--font-onest)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        float: "0 24px 48px -16px rgb(var(--c-shadow) / 0.28), 0 4px 12px -4px rgb(var(--c-shadow) / 0.14)",
        soft: "0 1px 2px rgb(var(--c-shadow) / 0.05), 0 16px 40px -12px rgb(var(--c-shadow) / 0.18)",
        // App cards: a faint top light and a short drop so they sit above the background.
        panel: "inset 0 1px 0 rgb(255 255 255 / 0.045), 0 1px 2px rgb(var(--c-shadow) / 0.25), 0 14px 32px -18px rgb(var(--c-shadow) / 0.55)",
        "soft-lg": "0 2px 4px rgb(var(--c-shadow) / 0.06), 0 28px 56px -16px rgb(var(--c-shadow) / 0.26)",
        "float-lg": "0 36px 64px -18px rgb(var(--c-shadow) / 0.38), 0 8px 20px -6px rgb(var(--c-shadow) / 0.18)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "marquee": {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        "step-progress": {
          "0%": { width: "0%" },
          "100%": { width: "100%" },
        },
        "word-in": {
          "0%": { opacity: "0", translate: "0 0.3em" },
          "100%": { opacity: "1", translate: "0 0" },
        },
        "letter-in": {
          "0%": { opacity: "0", filter: "blur(10px)", translate: "0 0.3em" },
          "100%": { opacity: "1", filter: "blur(0)", translate: "0 0" },
        },
        "word-out": {
          "0%": { opacity: "1", filter: "blur(0)", translate: "0 0" },
          "100%": { opacity: "0", filter: "blur(10px)", translate: "0 -0.25em" },
        },
        "hero-in": {
          "0%": { opacity: "0", translate: "0 18px", filter: "blur(6px)" },
          "100%": { opacity: "1", translate: "0 0", filter: "blur(0)" },
        },
        "note-pop": {
          "0%": { transform: "scale(1)" },
          "40%": { transform: "scale(1.18)" },
          "100%": { transform: "scale(1)" },
        },
        "cursor-tap": {
          "0%, 70%, 100%": { transform: "translate(0, 0) scale(1)" },
          "78%": { transform: "translate(-3px, -3px) scale(0.9)" },
          "86%": { transform: "translate(0, 0) scale(1)" },
        },
        "arrow-nudge": {
          "0%, 82%, 100%": { transform: "translateX(0)" },
          "88%": { transform: "translateX(4px)" },
        },
        "rise-in": {
          "0%": { opacity: "0", translate: "0 16px" },
          "100%": { opacity: "1", translate: "0 0" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.5s ease-out forwards",
        "marquee": "marquee 35s linear infinite",
        "step-progress": "step-progress 8s linear forwards",
        "word-in": "word-in 180ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "letter-in": "letter-in 220ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "word-out": "word-out 180ms cubic-bezier(0.4, 0, 1, 1) forwards",
        "hero-in": "hero-in 300ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "note-pop": "note-pop 260ms cubic-bezier(0.22, 1, 0.36, 1)",
        "cursor-tap": "cursor-tap 2.8s cubic-bezier(0.22, 1, 0.36, 1) infinite",
        "arrow-nudge": "arrow-nudge 3.2s cubic-bezier(0.22, 1, 0.36, 1) infinite",
        "rise-in": "rise-in 300ms cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [],
};
export default config;

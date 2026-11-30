/**
 * Re-mounts on every section change, so each section enters with a short fade and rise.
 * The shell (sidebar, header) stays still. No movement with prefers-reduced-motion.
 */
export default function AppSectionTemplate({ children }: { children: React.ReactNode }) {
  return <div className="h-full motion-safe:animate-[huntly-section-in_220ms_cubic-bezier(0.22,1,0.36,1)_backwards]">{children}</div>;
}

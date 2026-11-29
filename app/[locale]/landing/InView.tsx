"use client";

import { useEffect, useRef, useState, type ElementType, type ReactNode } from "react";

/**
 * Marks its element with data-inview="true" the first time it scrolls into view,
 * so children can play a one-off entrance with group-data-[inview=true]:… classes.
 * Content is fully visible without JS; only the decoration animates.
 */
export default function InView({
  as: Tag = "div",
  className = "",
  children,
  threshold = 0.25,
  ...rest
}: {
  as?: ElementType;
  className?: string;
  children: ReactNode;
  threshold?: number;
  [key: string]: unknown;
}) {
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    // Reduced motion: show everything at once, no entrances.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);

  return (
    <Tag ref={ref} data-inview={seen ? "true" : "false"} className={`group ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

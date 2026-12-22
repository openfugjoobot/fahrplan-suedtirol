"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
}

/**
 * Zeigt das Kind-Element an, sobald es in den sichtbaren Bereich scrollt.
 * Der Übergang läuft über CSS: `.fp-reveal` + `.fp-reveal--visible`.
 */
export function ScrollReveal({ children, className }: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Ohne IntersectionObserver (jsdom, alte Browser): sofort zeigen.
    if (typeof IntersectionObserver === "undefined") {
      el.classList.add("fp-reveal--visible");
      return;
    }

    const observer = new IntersectionObserver(
      (eintraege) => {
        const entry = eintraege[0];
        if (entry?.isIntersecting) {
          el.classList.add("fp-reveal--visible");
          observer.unobserve(el);
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className={`fp-reveal${className ? ` ${className}` : ""}`}>
      {children}
    </div>
  );
}
"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";

interface ScreenCarouselProps {
  /** Ein oder mehrere Bildnamen (ohne -dark/-light-Suffix). */
  names: string[];
  alt: string;
  /** Millisekunden pro Folie, Standard 5000. */
  interval?: number;
}

/**
 * Telefon-Rahmen, der durch eine Liste von Ansichten blättert.
 * Das jeweils passende Hell-/Dunkel-Bild wird automatisch aus dem
 * Theme der Seite gewählt.
 */
export function ScreenCarousel({ names, alt, interval = 5_000 }: ScreenCarouselProps) {
  const [index, setIndex] = useState(0);
  const [topic, setTopic] = useState<"dark" | "light">("dark");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Theme erkennen
  const detectTheme = useCallback((): "dark" | "light" => {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "light") return "light";
    if (attr === "dark") return "dark";
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }, []);

  useEffect(() => {
    setTopic(detectTheme());

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => setTopic(detectTheme());
    media.addEventListener("change", handler);

    const observer = new MutationObserver(() => setTopic(detectTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    return () => {
      media.removeEventListener("change", handler);
      observer.disconnect();
    };
  }, [detectTheme]);

  // Automatisches Blättern
  useEffect(() => {
    if (names.length <= 1) return;
    timerRef.current = setInterval(() => {
      setIndex((i) => (i + 1) % names.length);
    }, interval);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [names, interval]);

  // Blättert auf Klick / Touch
  const next = () => {
    setIndex((i) => (i + 1) % names.length);
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = setInterval(() => setIndex((i) => (i + 1) % names.length), interval);
    }
  };

  // Pausieren, wenn nicht sichtbar
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!timerRef.current && names.length > 1) {
            timerRef.current = setInterval(() => setIndex((i) => (i + 1) % names.length), interval);
          }
        } else {
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
        }
      },
      { threshold: 0.1 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [names, interval]);

  return (
    <figure className="fp-landing__phone" ref={containerRef} onClick={next}>
      {names.map((name, i) => (
        <Image
          key={name}
          src={`/landing/${name}-${topic}.png`}
          alt={i === index ? alt : ""}
          width={780}
          height={1688}
          sizes="(min-width: 900px) 20vw, 45vw"
          priority={i === 0}
          className={`fp-landing__screenImg fp-landing__screenImg--${i === index ? "active" : "hidden"}`}
        />
      ))}
      {names.length > 1 && (
        <div className="fp-landing__dots">
          {names.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Folie ${i + 1}`}
              className={`fp-landing__dot${i === index ? " fp-landing__dot--active" : ""}`}
              onClick={(e) => {
                e.stopPropagation();
                setIndex(i);
              }}
            />
          ))}
        </div>
      )}
    </figure>
  );
}

/** Fallback für Server-Rendering: zeigt nur das erste Bild. */
export function ScreenCarouselFallback({ name, alt }: { name: string; alt: string }) {
  return (
    <figure className="fp-landing__phone">
      <Image
        src={`/landing/${name}-dark.png`}
        alt={alt}
        width={780}
        height={1688}
        sizes="(min-width: 900px) 20vw, 45vw"
        priority
      />
    </figure>
  );
}
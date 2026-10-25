"use client";

import { useEffect, useRef, useState } from "react";

interface ScreenCarouselProps {
  names: string[];
  alt: string;
  interval?: number;
}

export function ScreenCarousel({ names, alt, interval = 5_000 }: ScreenCarouselProps) {
  const [index, setIndex] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (names.length <= 1) return;
    timerRef.current = setInterval(() => {
      setIndex((i) => (i + 1) % names.length);
    }, interval);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [names, interval]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || names.length <= 1) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!timerRef.current) {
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
  }, [names.length, interval]);

  return (
    <figure
      className="fp-landing__phone fp-carousel"
      ref={containerRef}
      style={{ cursor: names.length > 1 ? "pointer" : "default" }}
      onClick={() => names.length > 1 && setIndex((i) => (i + 1) % names.length)}
    >
      {names.map((name, i) => (
        <picture
          key={name}
          className={`fp-carousel__slide${i === index ? " fp-carousel__slide--active" : ""}`}
        >
          <source srcSet={`/landing/${name}-dark.png`} media="(prefers-color-scheme: dark)" />
          <img
            src={`/landing/${name}-light.png`}
            alt={i === index ? alt : ""}
            width={780}
            height={1688}
            loading={i === 0 ? "eager" : "lazy"}
          />
        </picture>
      ))}
      {names.length > 1 && (
        <div className="fp-carousel__dots">
          {names.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Folie ${i + 1}`}
              className={`fp-carousel__dot${i === index ? " fp-carousel__dot--active" : ""}`}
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

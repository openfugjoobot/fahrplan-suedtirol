"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  names: string[];
  alt: string;
  captions?: string[];
  interval?: number;
}

/**
 * Ein Slider fuer alle App-Ansichten: die Bilder liegen in einem Track
 * nebeneinander und werden per CSS-Transform durchgeschoben.
 */
export function ScreenCarousel({ names, alt, captions, interval = 4000 }: Props) {
  const [idx, setIdx] = useState(0);
  const [mounted, setMounted] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const multi = names.length > 1;

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!multi || !mounted) return;
    timer.current = setInterval(() => setIdx((i) => (i + 1) % names.length), interval);
    return () => clearInterval(timer.current);
  }, [multi, mounted, names.length, interval]);

  const go = (i: number) => {
    setIdx(i);
    if (timer.current) clearInterval(timer.current);
    if (multi) {
      timer.current = setInterval(() => setIdx((n) => (n + 1) % names.length), interval);
    }
  };

  return (
    <div className="fp-slider">
      <figure className="fp-slider__viewport">
        <div
          className="fp-slider__track"
          style={{ "--fp-idx": idx } as React.CSSProperties}
        >
          {names.map((name, i) => (
            <div className="fp-slider__slide" key={name}>
              <picture>
                <source srcSet={`/landing/mockups/${name}-dark.png`} media="(prefers-color-scheme: dark)" />
                <img
                  src={`/landing/mockups/${name}-light.png`}
                  alt={i === idx ? (captions?.[i] ?? alt) : ""}
                  width={390}
                  height={844}
                  loading={i === 0 ? "eager" : "lazy"}
                />
              </picture>
            </div>
          ))}
        </div>
      </figure>

      <p className="fp-landing__caption">{captions?.[idx] ?? alt}</p>

      {multi && (
        <div className="fp-slider__dots">
          {names.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Bild ${i + 1}`}
              aria-current={i === idx ? "true" : undefined}
              className={i === idx ? "fp-slider__dot fp-slider__dot--on" : "fp-slider__dot"}
              onClick={() => go(i)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

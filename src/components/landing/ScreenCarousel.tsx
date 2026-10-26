"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  names: string[];
  alt: string;
  interval?: number;
}

/**
 * Einfacher Bild-Slider: alle Bilder in einem Track, verschoben per
 * CSS-Transform. Nur das aktive Bild ist sichtbar.
 */
export function ScreenCarousel({ names, alt, interval = 3500 }: Props) {
  const [idx, setIdx] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const multi = names.length > 1;

  useEffect(() => {
    if (!multi) return;
    timer.current = setInterval(() => setIdx((i) => (i + 1) % names.length), interval);
    return () => clearInterval(timer.current);
  }, [multi, names.length, interval]);

  return (
    <figure className="fp-slider">
      <div className="fp-slider__viewport">
        <div
          className="fp-slider__track"
          style={{ transform: `translateX(-${idx * 100}%)` }}
        >
          {names.map((name, i) => (
            <div className="fp-slider__slide" key={name}>
              <img
                src={`/landing/${name}-dark.png`}
                alt={i === idx ? alt : ""}
                width={390}
                height={844}
                loading={i === 0 ? "eager" : "lazy"}
              />
            </div>
          ))}
        </div>
      </div>
      {multi && (
        <div className="fp-slider__dots">
          {names.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Bild ${i + 1}`}
              className={i === idx ? "fp-slider__dot fp-slider__dot--on" : "fp-slider__dot"}
              onClick={() => setIdx(i)}
            />
          ))}
        </div>
      )}
    </figure>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";

interface Props {
  names: string[];
  alt: string;
  interval?: number;
}

export function ScreenCarousel({ names, alt, interval = 4_000 }: Props) {
  const [idx, setIdx] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);

  useEffect(() => {
    if (names.length < 2) return;
    timer.current = setInterval(() => setIdx((i) => (i + 1) % names.length), interval);
    return () => clearInterval(timer.current);
  }, [names.length, interval]);

  const go = (i: number) => {
    setIdx(i);
    clearInterval(timer.current);
    timer.current = setInterval(() => setIdx((n) => (n + 1) % names.length), interval);
  };

  return (
    <figure
      className="fp-carousel"
      onClick={() => names.length > 1 && go((idx + 1) % names.length)}
    >
      <div className="fp-carousel__frame">
        {names.map((name, i) => (
          <img
            key={name}
            src={`/landing/${name}-dark.png`}
            alt={i === idx ? alt : ""}
            width={390}
            height={844}
            loading={i === 0 ? "eager" : "lazy"}
            className={`fp-carousel__img${i === idx ? " fp-carousel__img--on" : ""}`}
          />
        ))}
      </div>
      {names.length > 1 && (
        <div className="fp-carousel__dots">
          {names.map((_, i) => (
            <button
              key={i}
              aria-label={`Folie ${i + 1}`}
              className={`fp-carousel__dot${i === idx ? " fp-carousel__dot--on" : ""}`}
              onClick={(e) => { e.stopPropagation(); go(i); }}
            />
          ))}
        </div>
      )}
    </figure>
  );
}

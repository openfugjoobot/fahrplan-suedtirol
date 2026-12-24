"use client";

import { useRef } from "react";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useT } from "@/i18n/provider";
import { prefersReducedMotion } from "@/lib/motion";
import { Icon } from "@/components/ui/Icon";
import type { MessageKey } from "@/i18n/messages";

export interface StripSlide {
  /** Ordnername der Aufnahme in `public/landing/mockups`. */
  name: string;
  /** Bildbeschreibung (zugleich Beschriftung) aus dem Katalog. */
  alt: MessageKey;
}

interface Props {
  locale: string;
  slides: readonly StripSlide[];
}

/**
 * Die App-Ansichten als Karussell.
 *
 * Echte Aufnahmen, keine Nachbauten: jede Kachel ist ein Bildschirmfoto der
 * Auskunft im gespeicherten Farbschema und in der Sprache der Seite. Mobil
 * wischt der Streifen mit Snap; die beiden Pfeile schieben ihn um genau eine
 * Kachel weiter. Kein Autoplay — die Seite bewegt nichts, was niemand
 * angefordert hat.
 */
export function ScreenStrip({ locale, slides }: Props) {
  const t = useT();
  const thema = useAppTheme();
  const trackRef = useRef<HTMLUListElement>(null);

  const schieben = (richtung: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    const kachel = track.querySelector<HTMLElement>(".fp-strip__item");
    const schritt = kachel
      ? kachel.getBoundingClientRect().width + 18
      : Math.max(220, track.clientWidth * 0.7);
    track.scrollBy({
      left: richtung * schritt,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  };

  return (
    <div className="fp-carousel">
      <ul
        ref={trackRef}
        className="fp-strip"
        /* Der Streifen scrollt: ohne Fokus kommt man mit der Tastatur nicht an die Bilder. */
        tabIndex={0}
        aria-label={t("landing.screensTitle")}
      >
        {slides.map((slide, i) => (
          <li key={slide.name} className="fp-strip__item">
            <div className="fp-strip__frame">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/landing/mockups/${slide.name}-${thema}-${locale}.webp`}
                alt={t(slide.alt)}
                width={740}
                height={1532}
                loading="lazy"
              />
            </div>
            <p className="fp-strip__head">
              <span className="fp-strip__label">{t(slide.alt)}</span>
              <span className="fp-strip__count">
                {`${String(i + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`}
              </span>
            </p>
          </li>
        ))}
      </ul>
      <div className="fp-carousel__nav">
        <button
          type="button"
          aria-label={t("landing.carouselPrev")}
          title={t("landing.carouselPrev")}
          onClick={() => schieben(-1)}
        >
          <Icon name="arrow-left" size={18} />
        </button>
        <button
          type="button"
          aria-label={t("landing.carouselNext")}
          title={t("landing.carouselNext")}
          onClick={() => schieben(1)}
        >
          <Icon name="arrow-right" size={18} />
        </button>
      </div>
    </div>
  );
}

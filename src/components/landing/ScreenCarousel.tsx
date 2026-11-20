"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useT } from "@/i18n/provider";

interface Props {
  names: string[];
  alt: string;
  captions?: string[];
  interval?: number;
  /**
   * Sprache des Abschnitts. Die Screenshots gibt es je Sprache, damit auf
   * `/it/landing` keine deutsche Oberflaeche zu sehen ist (Wunsch 31.10.).
   */
  locale: string;
}

/** Ab dieser Breite und nur mit Maus/Stift: drei Bilder nebeneinander. */
const BREITE_DREI = 900;

/**
 * Slider fuer die App-Ansichten.
 *
 * Aufbau bewusst einfach:
 *   - mobil (schmal oder Touch): EIN Bild pro Ansicht, Track = n Bilder
 *   - Desktop (breit + Zeiger): DREI Bilder pro Ansicht
 *
 * Wie viele Bilder gleichzeitig passen, entscheidet `perView`. Der Track
 * verschiebt sich dann um genau ein Bild. Alle Breiten kommen aus einem
 * Faktor (`100 / perView`), damit Bild und Kachel nie auseinanderlaufen.
 */
export function ScreenCarousel({ names, alt, captions, interval = 4000, locale }: Props) {
  const t = useT();
  const [idx, setIdx] = useState(0);
  const [perView, setPerView] = useState(1);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  /*
    Anzahl gleichzeitig sichtbarer Bilder. Bewusst per JS statt nur per
    CSS-Media-Query: Handys melden durch hohe Pixeldichte oder Querformat
    leicht eine Breite ueber 900 px, hatten dann drei Spalten und ein Bild
    lief seitlich raus. `pointer: fine` schliesst Touch aus.
  */
  useEffect(() => {
    // Ohne matchMedia (jsdom in Tests, sehr alte Browser): ein Bild pro Ansicht.
    if (typeof window.matchMedia !== "function") return;
    const breit = window.matchMedia(`(min-width: ${BREITE_DREI}px)`);
    const zeiger = window.matchMedia("(pointer: fine)");
    const pruefen = () => setPerView(breit.matches && zeiger.matches ? 3 : 1);
    pruefen();
    breit.addEventListener("change", pruefen);
    zeiger.addEventListener("change", pruefen);
    return () => {
      breit.removeEventListener("change", pruefen);
      zeiger.removeEventListener("change", pruefen);
    };
  }, []);

  // Hoechster erreichbarer Startpunkt: bei drei Bildern bleibt der Track stehen,
  // sobald die letzten drei sichtbar sind.
  const maxIdx = Math.max(0, names.length - perView);

  useEffect(() => {
    setIdx((i) => Math.min(i, maxIdx));
  }, [maxIdx]);

  const weiter = useCallback(() => {
    setIdx((i) => (i >= maxIdx ? 0 : i + 1));
  }, [maxIdx]);

  useEffect(() => {
    if (names.length <= perView) return;
    timer.current = setInterval(weiter, interval);
    return () => clearInterval(timer.current);
  }, [weiter, names.length, perView, interval]);

  const go = (i: number) => {
    setIdx(Math.min(i, maxIdx));
  };

  // Ein Bild ist `100 / perView` breit; der Abstand wird ueber `gap` geregelt
  // und in der Verschiebung mitgerechnet, damit die Bilder buendig sitzen.
  const schritt = `calc((100% + var(--fp-slider-gap)) / ${perView})`;

  return (
    <div className="fp-slider" data-per-view={perView}>
      <figure className="fp-slider__viewport">
        <div
          className="fp-slider__track"
          style={{
            "--fp-idx": idx,
            "--fp-per-view": perView,
            gap: "var(--fp-slider-gap)",
            transform: `translateX(calc(var(--fp-idx) * -1 * ${schritt}))`,
          } as React.CSSProperties}
        >
          {names.map((name, i) => (
            <div className="fp-slider__slide" key={name}>
              {/*
                Bild je Sprache UND je Farbschema: `/landing/mockups/
                <ansicht>-<schema>-<sprache>.png`. Die Sprache kommt von aussen,
                weil diese Komponente sie nicht kennt (sie liegt in `[locale]`).
                Fehlt ein Bild, zeigt der Browser das leere Kachelfeld statt
                eines fremdsprachigen Screenshots — deshalb werden alle sechs
                Varianten mitgeliefert (scripts/capture-landing-v2.mjs).
              */}
              <picture>
                <source srcSet={`/landing/mockups/${name}-dark-${locale}.png`} media="(prefers-color-scheme: dark)" />
                <img
                  src={`/landing/mockups/${name}-light-${locale}.png`}
                  alt={i >= idx && i < idx + perView ? (captions?.[i] ?? alt) : ""}
                  width={740}
                  height={1532}
                  loading={i === 0 ? "eager" : "lazy"}
                />
              </picture>
            </div>
          ))}
        </div>
      </figure>

      <p className="fp-landing__caption">{captions?.[idx] ?? alt}</p>

      {names.length > perView && (
        <div className="fp-slider__dots">
          {Array.from({ length: maxIdx + 1 }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={t("landing.slide", { n: i + 1 })}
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

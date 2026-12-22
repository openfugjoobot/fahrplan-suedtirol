"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useT } from "@/i18n/provider";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { REDUCED_MOTION_QUERY } from "@/lib/motion";

interface Props {
  names: string[];
  alt: string;
  captions?: string[];
  /**
   * Titel je Dreiergruppe, in derselben Reihenfolge wie `names`.
   *
   * Auf dem Desktop stehen drei Bilder nebeneinander; dort nennt die
   * Unterschrift die Gruppe statt des linken Bildes. Mobil ist jedes Bild
   * seine eigene Seite und traegt weiter seinen eigenen Text.
   */
  groups?: string[];
  interval?: number;
  /**
   * Sprache des Abschnitts. Die Screenshots gibt es je Sprache, damit auf
   * `/it/landing` keine deutsche Oberflaeche zu sehen ist (Wunsch 31.10.).
   */
  locale: string;
}

/** Ab dieser Breite und nur mit Maus/Stift: drei Bilder nebeneinander. */
import { LANDING_WIDE_MIN } from "@/lib/breakpoints";

/**
 * Slider fuer die App-Ansichten.
 *
 * Aufbau bewusst einfach:
 *   - mobil (schmal oder Touch): EIN Bild pro Seite, Seiten = Bilder
 *   - Desktop (breit + Zeiger): DREI Bilder pro Seite
 *
 * Die Ansichten sind inhaltlich in Dreiergruppen sortiert (suchen, Haltestelle,
 * Verbindung, unterwegs, Bilanz). Auf dem Desktop ist eine Seite deshalb genau
 * eine Gruppe; auf dem Telefon ist jedes Bild eine Seite. Die Punkte zaehlen
 * SEITEN, nicht Bilder — sonst haette der Desktop 13 Punkte fuer fuenf
 * Gruppen und ruecke bei jedem Tipp nur ein Bild weiter.
 *
 * Wie viele Bilder gleichzeitig passen, entscheidet `perView`. Alle Breiten
 * kommen aus einem Faktor (`100 / perView`), damit Bild und Kachel nie
 * auseinanderlaufen.
 */
export function ScreenCarousel({
  names,
  alt,
  captions,
  groups,
  interval = 4000,
  locale,
}: Props) {
  const t = useT();
  /** Seite, nicht Bild: auf dem Desktop eine Dreiergruppe. */
  const [idx, setIdx] = useState(0);
  const [perView, setPerView] = useState(1);
  /** Hält das Weiterlaufen an, solange jemand hinsieht oder bedient. */
  const [pausiert, setPausiert] = useState(false);
  /** Dauerhafte Pause ueber den Knopf (WCAG 2.2.2), unabhaengig von Hover/Fokus. */
  const [manuellPausiert, setManuellPausiert] = useState(false);
  const reduceMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  /*
    Farbschema der Aufnahmen: die gespeicherte Wahl der App, nicht die des
    Betriebssystems. Vorher entschied `<source media="(prefers-color-scheme:
    dark)">` — auf einem hellen Rechner mit dunkler App zeigte die Landing
    dunkle Screenshots einer hellen Oberflaeche (und umgekehrt).
    `data-theme` setzt das Boot-Skript VOR dem Laden, hier wird nur gelesen.
  */
  const [dunkel, setDunkel] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  /*
    Anzahl gleichzeitig sichtbarer Bilder. Bewusst per JS statt nur per
    CSS-Media-Query: Handys melden durch hohe Pixeldichte oder Querformat
    leicht eine Breite ueber 900 px, hatten dann drei Spalten und ein Bild
    lief seitlich raus. `pointer: fine` schliesst Touch aus.
  */
  useEffect(() => {
    // Ohne matchMedia (jsdom in Tests, sehr alte Browser): ein Bild pro Seite.
    if (typeof window.matchMedia !== "function") return;
    const breit = window.matchMedia(`(min-width: ${LANDING_WIDE_MIN}px)`);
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

  useEffect(() => {
    const lesen = () => setDunkel(document.documentElement.dataset.theme === "dark");
    lesen();
    const beobachter = new MutationObserver(lesen);
    beobachter.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => beobachter.disconnect();
  }, []);

  // Seitenzahl: bei drei Bildern je Seite sind 15 Ansichten fuenf Seiten.
  const seiten = Math.max(1, Math.ceil(names.length / perView));
  const maxIdx = seiten - 1;
  /*
    Erstes sichtbares Bild der Seite. Auf der letzten Seite wird geklemmt,
    damit eine angebrochene Dreiergruppe nicht ins Leere schiebt.
  */
  const erste = Math.min(idx * perView, Math.max(0, names.length - perView));

  useEffect(() => {
    setIdx((i) => Math.min(i, maxIdx));
  }, [maxIdx]);

  const weiter = useCallback(() => {
    setIdx((i) => (i >= maxIdx ? 0 : i + 1));
  }, [maxIdx]);

  useEffect(() => {
    if (seiten <= 1) return;
    /*
      „Bewegung reduzieren" und „ich sehe gerade hin" halten den Slider an.
      Ohne das springt er bei reduce weiterhin alle 4 s hart um, und
      automatisch laufender Inhalt braucht eine Pause (WCAG 2.2).
    */
    if (reduceMotion || pausiert || manuellPausiert) return;
    timer.current = setInterval(weiter, interval);
    return () => clearInterval(timer.current);
  }, [weiter, seiten, interval, reduceMotion, pausiert, manuellPausiert]);

  const go = (i: number) => {
    setIdx(Math.min(i, maxIdx));
  };

  // Ein Bild ist `100 / perView` breit; der Abstand wird ueber `gap` geregelt
  // und in der Verschiebung mitgerechnet, damit die Bilder buendig sitzen.
  const schritt = `calc((100% + var(--fp-slider-gap)) / ${perView})`;

  /** Unterschrift der aktuellen Seite: Gruppe auf dem Desktop, Bild mobil. */
  const untertitel = perView === 1 ? captions?.[idx] : groups?.[idx];

  return (
    <div
      className="fp-slider"
      data-per-view={perView}
      onMouseEnter={() => setPausiert(true)}
      onMouseLeave={() => setPausiert(false)}
      onFocusCapture={() => setPausiert(true)}
      onBlurCapture={() => setPausiert(false)}
    >
      <figure className="fp-slider__viewport">
        <div
          className="fp-slider__track"
          style={{
            "--fp-idx": idx,
            "--fp-first": erste,
            "--fp-per-view": perView,
            gap: "var(--fp-slider-gap)",
            transform: `translateX(calc(var(--fp-first) * -1 * ${schritt}))`,
          } as React.CSSProperties}
        >
          {names.map((name, i) => (
            <div className="fp-slider__slide" key={name}>
              {/*
                Bild je Sprache UND je Farbschema: `/landing/mockups/
                <ansicht>-<schema>-<sprache>.webp`. Die Sprache kommt von aussen,
                weil diese Komponente sie nicht kennt (sie liegt in `[locale]`).
                Fehlt ein Bild, zeigt der Browser das leere Kachelfeld statt
                eines fremdsprachigen Screenshots — deshalb werden alle sechs
                Varianten mitgeliefert (scripts/capture-landing-v2.mjs).
              */}
              {/*
                Kein `next/image`: Die Aufnahmen sind fertige Screenshots mit
                fester Groesse (740x1532), und `src` wechselt mit dem Theme.
                Ein Optimierer wuerde hier nur eine zweite Bildquelle bauen.
              */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/landing/mockups/${name}-${dunkel ? "dark" : "light"}-${locale}.webp`}
                alt={i >= erste && i < erste + perView ? (captions?.[i] ?? alt) : ""}
                width={740}
                height={1532}
                loading={i === 0 ? "eager" : "lazy"}
              />
            </div>
          ))}
        </div>
      </figure>

      <p className="fp-landing__caption">{untertitel ?? alt}</p>

      {seiten > 1 && (
        <div className="fp-slider__dots">
          {Array.from({ length: seiten }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={t("landing.slide", { n: i + 1 })}
              aria-current={i === idx ? "true" : undefined}
              className={i === idx ? "fp-slider__dot fp-slider__dot--on" : "fp-slider__dot"}
              onClick={() => go(i)}
            />
          ))}
          {seiten > 1 && !reduceMotion && (
            <button
              type="button"
              className="fp-slider__toggle"
              onClick={() => setManuellPausiert((p) => !p)}
            >
              {t(manuellPausiert ? "landing.slidePlay" : "landing.slidePause")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

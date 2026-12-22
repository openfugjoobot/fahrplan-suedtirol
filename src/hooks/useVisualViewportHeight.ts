"use client";

import { useEffect, useState } from "react";

/**
 * Hoehe des sichtbaren Ausschnitts in Pixeln — also ohne Bildschirmtastatur.
 *
 * `100dvh` und `window.innerHeight` beschreiben das Layout-Viewport; auf iOS
 * bleibt das unveraendert gross, waehrend die Tastatur die untere Haelfte
 * verdeckt. Wer eine Liste danach bemesst, schneidet genau die Treffer ab,
 * die man gerade sucht. `visualViewport` meldet den Bereich, den man
 * tatsaechlich sieht (siehe React Aria, „Creating an accessible autocomplete
 * experience").
 *
 * `null` heisst: die API fehlt (aeltere Browser, jsdom) — der Aufrufer nimmt
 * dann seinen CSS-Rueckfall.
 */
export function useVisualViewportHeight(): number | null {
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const messen = () => setHeight(Math.round(viewport.height));
    messen();
    viewport.addEventListener("resize", messen);
    viewport.addEventListener("scroll", messen);
    window.addEventListener("resize", messen);
    return () => {
      viewport.removeEventListener("resize", messen);
      viewport.removeEventListener("scroll", messen);
      window.removeEventListener("resize", messen);
    };
  }, []);

  return height;
}

"use client";

import { useEffect, useState } from "react";

/**
 * Farbschema der App als Zustand.
 *
 * Das Theme steht als `data-theme` am `<html>` und wird vom Umschalter der
 * Auskunft gesetzt (Boot-Skript vor dem ersten Bild). Die Landing Page muss
 * dem Wechsel folgen, ohne neu zu laden — sonst zeigte sie nach dem Umschalten
 * weiter die Aufnahmen des alten Schemas. Muster und Beobachtung wie im
 * frueheren Karussell; hier als Hook, weil auch die Ansichten und der
 * Fahrtbegleiter folgen.
 */
export function useAppTheme(): "light" | "dark" {
  const [thema, setThema] = useState<"light" | "dark">("light");

  useEffect(() => {
    const lesen = () => setThema(document.documentElement.dataset.theme === "dark" ? "dark" : "light");
    lesen();
    const beobachter = new MutationObserver(lesen);
    beobachter.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => beobachter.disconnect();
  }, []);

  return thema;
}

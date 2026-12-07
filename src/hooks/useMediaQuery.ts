"use client";

import { useEffect, useState } from "react";

/**
 * Eine CSS-Medienabfrage als React-Zustand.
 *
 * Warum es das gibt: Die Spaltenbreite der Auskunft steht in CSS
 * (`min-[1332px]:` usw.), die Karten-Insets aber in JS. Liefen beide
 * auseinander, rechnete die Kamera mit einer Spalte, die es gar nicht gibt —
 * genau das war der Fehler vom 07.12. (bei 900 px Fensterbreite wurde der
 * linke Rand auf 888 px gesetzt, die Kamera landete in der Schweiz). Mit
 * derselben Abfrage in CSS und JS gibt es diesen Zustand nicht mehr.
 *
 * Startwert ist `false` (Server und erster Client-Render identisch); nach dem
 * Mounten kommt der echte Wert. Wer das im ersten Render braucht, muss die
 * Abfrage serverseitig kennen — hier ist das nicht der Fall, weil ohne
 * geoeffnetes Detail ohnehin der kleinere Rand gilt.
 */
export function useMediaQuery(query: string): boolean {
  const [passt, setPasst] = useState(false);

  useEffect(() => {
    // jsdom und sehr alte Browser: bei `false` bleiben.
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(query);
    const update = () => setPasst(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return passt;
}

"use client";

import { useEffect, useState } from "react";

/*
 * Grenze wie Tailwinds `md:` (768 px): bis 767 px gilt das Blatt-Layout, ab
 * 768 px das Desktop-Layout. Vorher stand hier 720 px, während `md:` erst ab
 * 768 px greift — zwischen 721 und 767 px war die App weder mobil noch
 * Desktop: die Suchkarte lag im normalen Fluss, die Karte fehlte (gemessen
 * 07.12. bei 740 px). Eine Grenze für JS, CSS und die Karten-Insets.
 */
const QUERY = "(max-width: 767px)";

/**
 * Dieselbe Grenze als Funktion für Nicht-Hook-Kontext (Klick-Handler).
 * Eine Quelle für beides, damit Media-Query und Logik nicht auseinanderlaufen.
 */
export function isMobileViewport(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia(QUERY).matches;
}

/**
 * Renders one layout branch instead of hiding a duplicate with CSS — otherwise
 * both copies exist in the DOM and confuse tests and screen readers.
 */
export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    // Umgebungen ohne matchMedia (jsdom, alte Browser) bleiben bei „nicht mobil" —
    // wie `isMobileViewport`, das ebenfalls prueft.
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(QUERY);
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return mobile;
}

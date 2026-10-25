"use client";

import { useEffect, useState } from "react";

const QUERY = "(max-width: 720px)";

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

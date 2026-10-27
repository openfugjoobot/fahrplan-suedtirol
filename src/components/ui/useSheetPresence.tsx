"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Ein- und Austritt eines Sheets — dieselbe Bewegung für alle.
 *
 * Ohne den Austritt verschwindet ein Blatt hart: der Inhalt fällt mit dem
 * Zustand weg, und CSS hat dann nichts mehr zu animieren. Deshalb bleibt der
 * letzte Inhalt kurz im Baum, während `fp-sheet-out` läuft (200 ms laut Token).
 *
 * Nur `opacity`: ein `transform` am Elternteil würde ein `position: fixed`-Blatt
 * (mobil) auf den Elternteil beziehen und es verschieben.
 *
 * Vorher stand dieses Muster nur in `TimetableApp` (Liste und Detail). Filter,
 * Fahrpreise und Meldungen erschienen hart und verschwanden hart. Jetzt holt
 * es sich jedes Blatt über diesen Hook.
 */
const AUSTritt_MS = 260;

export function useSheetPresence(offen: boolean): {
  /** `data-sheet-state`-Wert oder `undefined`, wenn nichts zu zeigen ist. */
  state: "open" | "exit" | undefined;
  /** Im Baum halten, solange die Austrittsanimation läuft. */
  sichtbar: boolean;
} {
  const [sichtbar, setSichtbar] = useState(offen);

  useEffect(() => {
    if (offen) {
      setSichtbar(true);
      return;
    }
    const timer = window.setTimeout(() => setSichtbar(false), AUSTritt_MS);
    return () => window.clearTimeout(timer);
  }, [offen]);

  return { state: offen ? "open" : sichtbar ? "exit" : undefined, sichtbar };
}

/**
 * Hält den letzten Inhalt für die Austrittsanimation.
 *
 * Beim Schließen wird der Inhalt (`children`) sofort `null`; ohne die letzte
 * Fassung hätte CSS nichts mehr zu zeigen.
 */
export function useLastContent<T>(wert: T | null): T | null {
  const letzter = useRef<T | null>(wert);
  if (wert) letzter.current = wert;
  return wert ?? letzter.current;
}

/** Wrapper, der Ein- und Austritt nach innen durchreicht. */
export function SheetStage({
  offen,
  children,
}: {
  offen: boolean;
  children: (state: { state: "open" | "exit" | undefined; sichtbar: boolean }) => ReactNode;
}) {
  const presence = useSheetPresence(offen);
  if (!presence.sichtbar) return null;
  return <>{children(presence)}</>;
}

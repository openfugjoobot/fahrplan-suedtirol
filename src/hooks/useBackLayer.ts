"use client";

import { useEffect, useRef } from "react";
import { oeffneEbene, schliesseEbene } from "@/lib/backStack";

/**
 * Eine Ansicht als Ebene der Zurueck-Taste registrieren.
 *
 * `offen` ist der LOGISCHE Zustand (nicht die gerenderte Flaeche) — dieselben
 * Meldungen/Blaetter werden mobil und auf dem Desktop an verschiedenen Stellen
 * gezeichnet; pro Flaeche registriert gaebe es doppelte History-Eintraege.
 *
 * Beispiel: `useBackLayer("meldungen", messagesOpen, () => setMessagesOpen(false))`.
 * Zurueck schliesst dann die Meldungen, statt die Seite zu verlassen; das X
 * im Sheet baut den Eintrag ueber denselben Weg wieder ab (siehe
 * `lib/backStack.ts`).
 */
export function useBackLayer(key: string, offen: boolean, onClose: () => void): void {
  // Immer der aktuelle Handler — der Effekt soll nicht bei jedem Render binden.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!offen) return;
    const close = () => closeRef.current();
    oeffneEbene(key, close);
    return () => schliesseEbene(key, close);
  }, [key, offen]);
}

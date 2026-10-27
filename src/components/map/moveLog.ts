"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";

/** Eine aufgezeichnete Kartenbewegung. */
export interface MoveLog {
  /** Millisekunden seit dem Start der Aufzeichnung. */
  t: number;
  /** Was die Bewegung ausgelöst hat (Effekt-Name). */
  quelle: string;
  von: { zoom: number; lat: number; lng: number };
  nach: { zoom: number; lat: number; lng: number };
  /** Zoomstufen, die dazwischen lagen — mehr als 1 heißt „durchgerast". */
  zoomSchritte: number;
  /** Verschiebung in Bildschirmpixeln, grob gerechnet. */
  distanz: number;
  /** Dauer laut Leaflet, 0 bei einem Sprung. */
  dauer: number;
  /**
   * Wann die Bewegung begann und endete (ms seit Aufzeichnungsstart).
   * `t` allein sagt nur, dass etwas passierte — erst `start`/`ende` zeigt,
   * ob sich zwei Fahrten ueberlappen und eine die andere abwuergt.
   */
  start: number;
  ende: number;
}

/**
 * Zeichnet Kartenbewegungen auf.
 *
 * Zweck: feststellen, ob die App in einem Schritt mehrere Zoomstufen faehrt
 * oder mehrfach hintereinander springt. Ohne Messung ist das nicht zu
 * beurteilen — ein Screenshot zeigt nur den Endzustand.
 *
 * Die Aufzeichnung liegt im `window`, damit sie sich von außen (Playwright,
 * Konsole) abholen laesst:
 *
 *   window.__mapMoves              — alle Einträge
 *   window.__mapMovesClear()       — leeren
 *   window.__mapMovesSummary()     — Kurzfassung je Quelle
 *
 * Nur aktiv, wenn `?mapdebug=1` in der Adresse steht — im Alltag kostet die
 * Beobachtung nichts.
 */
export function useMoveLog(map: LeafletMap | null, enabled: boolean) {
  const laufend = useRef<MoveLog | null>(null);

  useEffect(() => {
    if (!map || !enabled) return;
    const start = performance.now();
    const liste: MoveLog[] = [];
    (window as unknown as Record<string, unknown>).__mapMoves = liste;
    (window as unknown as Record<string, unknown>).__mapMovesClear = () => liste.splice(0, liste.length);
    (window as unknown as Record<string, unknown>).__mapMovesSummary = () => {
      const je: Record<string, { n: number; schritte: number[]; dauer: number[] }> = {};
      for (const e of liste) {
        const s = (je[e.quelle] ??= { n: 0, schritte: [], dauer: [] });
        s.n += 1;
        s.schritte.push(e.zoomSchritte);
        s.dauer.push(e.dauer);
      }
      return Object.fromEntries(
        Object.entries(je).map(([k, v]) => [
          k,
          {
            anzahl: v.n,
            zoomSchritte: v.schritte,
            maxSchritte: Math.max(...v.schritte),
            dauer: v.dauer,
          },
        ]),
      );
    };

    const stand = () => {
      const c = map.getCenter();
      return { zoom: map.getZoom(), lat: c.lat, lng: c.lng };
    };

    /* Beginn merken: die Bewegung wird erst beim `moveend` ausgewertet. */
    const beiMovestart = () => {
      if (laufend.current) return;
      laufend.current = {
        t: Math.round(performance.now() - start),
        start: Math.round(performance.now() - start),
        ende: 0,
        quelle: "unbekannt",
        von: stand(),
        nach: stand(),
        zoomSchritte: 0,
        distanz: 0,
        dauer: 0,
      };
    };

    /* Wer die Bewegung ausgelöst hat, setzt die Komponente vorher — hier nur lesen. */
    const beiMoveend = () => {
      const eintrag = laufend.current;
      laufend.current = null;
      if (!eintrag) return;
      const nach = stand();
      const a = map.latLngToContainerPoint([eintrag.von.lat, eintrag.von.lng]);
      const b = map.latLngToContainerPoint([nach.lat, nach.lng]);
      eintrag.nach = nach;
      eintrag.ende = Math.round(performance.now() - start);
      eintrag.zoomSchritte = Math.abs(nach.zoom - eintrag.von.zoom);
      eintrag.distanz = Math.round(Math.hypot(b.x - a.x, b.y - a.y));
      /* Zuordnung ueber das zuletzt gesetzte Etikett. */
      const etikett = (window as unknown as Record<string, unknown>).__mapMoveLabel;
      if (typeof etikett === "string") eintrag.quelle = etikett;
      liste.push(eintrag);
    };

    map.on("movestart", beiMovestart);
    map.on("moveend", beiMoveend);
    return () => {
      map.off("movestart", beiMovestart);
      map.off("moveend", beiMoveend);
    };
  }, [map, enabled]);
}

/** Etikett setzen, bevor eine Kartenbewegung ausgelöst wird. */
export function markMove(quelle: string): void {
  if (typeof window === "undefined") return;
  (window as unknown as Record<string, unknown>).__mapMoveLabel = quelle;
}

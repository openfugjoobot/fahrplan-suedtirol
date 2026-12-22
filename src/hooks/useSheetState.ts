"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SHEET_MOTION_MS, sheetInsetFor, type SheetSnap } from "@/lib/sheetGeometry";

/**
 * Wie weit die Blätter aufgezogen sind und wie viel Platz die Karte darunter
 * braucht.
 *
 * Vorher lagen zwei Stufen, ein Inset und die Nachmessung mitten in
 * `useSearchView` (1.145 Zeilen). Die Regeln darin sind aus Messungen
 * entstanden und stehen hier mit Namen:
 *
 * - **Nachmessen bis stabil, nicht nach fester Zeit.** Die Blatthoehe animiert;
 *   eine Messung bei 240 ms traf gelegentlich noch ein Zwischenbild, und die
 *   Kamera passte die Route auf einen Rand ein, den es nicht mehr gab (Route
 *   hing sichtbar zu hoch, gemessen 12.12.).
 * - **Ein Timer, immer der letzte.** Wer in den 300 ms zweimal umschaltet,
 *   bekam sonst ein Inset zur schon veralteten Stufe.
 * - **`settlePeek` setzt nach der Animation noch einmal.** Die Hoehe steht erst
 *   dann wirklich fest; ohne den zweiten Griff blieb „mein Standort" und
 *   „in der Naehe" auf `full` (gemeldet: „sollten auf peek starten").
 */

export interface SheetState {
  listSnap: SheetSnap;
  detailSnap: SheetSnap;
  /** Platz, den die Blätter unten verdecken (px) — Grundlage der Karteneinpassung. */
  sheetInset: number;
  setListSnap: (snap: SheetSnap) => void;
  setDetailSnap: (snap: SheetSnap) => void;
  /** Inset für eine Stufe setzen und nachmessen, bis der Wert stabil ist. */
  applySheetInset: (snap: SheetSnap) => void;
  /** Beide Blätter klein und nach der Animation noch einmal messen. */
  settlePeek: () => void;
  /** Stufe am Blatt geändert (Ziehen oder Griff): Inset nachziehen. */
  onSnapChange: (snap: SheetSnap) => void;
  /** Liste ist das Blatt, das die Karte unten begrenzt — auch unter dem Detail. */
  settleList: (snap: SheetSnap) => void;
  settleDetail: (snap: SheetSnap) => void;
}

export function useSheetState(): SheetState {
  // Sheets starten immer klein (peek). Aufgezogen wird bewusst: Tipp oder
  // Griff — nicht automatisch, sonst verdeckt das Sheet die Karte.
  const [listSnap, setListSnapState] = useState<SheetSnap>("peek");
  const [detailSnap, setDetailSnapState] = useState<SheetSnap>("peek");
  const [sheetInset, setSheetInset] = useState(0);

  /**
   * Noch laufende Nachmessung. Ohne diesen Griff blieb der alte Timer stehen:
   * wer in den 300 ms zweimal umschaltet (Liste auf, Detail auf), bekam 300 ms
   * nach dem ERSTEN Umschalten ein Inset, das zur schon veralteten Stufe
   * gehoerte — die Route zentrierte dann auf dem falschen Streifen.
   */
  const insetTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(insetTimer.current), []);

  /**
   * Karten-Inset setzen und nach der Sheet-Animation nachmessen: die Höhe
   * animiert, direkt nach dem Umschalten wäre die Messung noch alt. Vorher
   * stand hier hart 300 ms — also 20 ms VOR dem Ende der Animation, und die
   * Karte rechnete ein Zwischenbild als Endstand.
   *
   * Deshalb nicht EINE Messung nach fester Zeit, sondern messen, bis zwei
   * Werte in Folge gleich bleiben.
   */
  const applySheetInset = useCallback((snap: SheetSnap) => {
    window.clearTimeout(insetTimer.current);
    let letzte = -1;
    let vorher: number | null = null;
    let stabil = 0;
    let versuche = 0;
    const messen = () => {
      const wert = sheetInsetFor(snap);
      if (wert !== letzte) {
        letzte = wert;
        setSheetInset(wert);
      }
      stabil = vorher != null && Math.abs(wert - vorher) <= 1 ? stabil + 1 : 0;
      vorher = wert;
      if (stabil >= 2 || versuche >= 14) return;
      versuche += 1;
      insetTimer.current = window.setTimeout(messen, 60);
    };
    messen();
  }, []);

  /**
   * Klein aufgehen, ohne dass jemand es nachtraeglich wieder gross macht.
   *
   * Gemeldet: „mein Standort, Kartenpunkt, in der Naehe sollten auf peek
   * starten — tun sie aber nicht." Ursache waren zwei Effekte, die die Stufe
   * NACH diesen Pfaden noch einmal setzten (Fahrten-Effekt und
   * Abfahrts-Effekt); beide sind jetzt auf das Abfahrts-SHEET festgelegt.
   * Hier wird die Stufe ausserdem nach der Einblend-Animation noch einmal
   * gesetzt, weil die Hoehe dann erst wirklich gemessen ist.
   */
  const settlePeek = useCallback(() => {
    setListSnapState("peek");
    setDetailSnapState("peek");
    applySheetInset("peek");
    window.setTimeout(() => {
      setListSnapState("peek");
      applySheetInset("peek");
    }, SHEET_MOTION_MS + 60);
  }, [applySheetInset]);

  /** Sheet-Stufe geändert: Karten-Inset für die Routen-Zentrierung nachziehen. */
  const onSnapChange = useCallback(
    (snap: SheetSnap) => {
      applySheetInset(snap);
    },
    [applySheetInset],
  );

  /**
   * Nutzer hat am Blatt gezogen: Stufe übernehmen und Inset nachziehen.
   * Die Liste ist das Sheet, das die Karte unten begrenzt — auch wenn das
   * Detail darüber liegt, ist ihre Kante die untere für die Karte.
   */
  const settleList = useCallback(
    (snap: SheetSnap) => {
      setListSnapState(snap);
      onSnapChange(snap);
    },
    [onSnapChange],
  );

  const settleDetail = useCallback(
    (snap: SheetSnap) => {
      setDetailSnapState(snap);
      /*
        Der Karten-Inset muss der Stufe folgen: vorher blieb er beim Ziehen des
        Details unverändert, die Kamera passte die Route auf den alten Rand ein
        (Route hing zu hoch, gemessen 12.12.).
      */
      applySheetInset(snap);
    },
    [applySheetInset],
  );

  return {
    listSnap,
    detailSnap,
    sheetInset,
    setListSnap: setListSnapState,
    setDetailSnap: setDetailSnapState,
    applySheetInset,
    settlePeek,
    onSnapChange,
    settleList,
    settleDetail,
  };
}

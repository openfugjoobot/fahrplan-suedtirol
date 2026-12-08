"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";
import { SHEET_SNAP, nearestSnap, sheetDragLimit, type SheetSnap } from "@/lib/sheetGeometry";
import { DRAG_HANDLE_TESTID, DRAG_SHEET_TESTID, MAP_OVERLAY, SEL } from "@/lib/sheetMarkers";

/**
 * Bottom-Sheet für Mobil mit zwei Stufen: klein (`peek`, 35 % der verfügbaren
 * Höhe) oder ganz (`full`, 100 %).
 *
 * Die Stufe kommt normalerweise von außen (`snap`); der Griff lässt sich nun
 * zusätzlich ziehen. Während der Geste hängt die Höhe direkt am Finger, beim
 * Loslassen rastet sie in die nächste Stufe ein — und meldet das nach außen,
 * damit das Overlay dieselbe Stufe kennt.
 */
export function DragSheet({
  children,
  className,
  snap,
  onSnapChange,
  onInteract,
  onSnapSettled,
  handle = true,
  noMask = false,
}: {
  children: ReactNode;
  className?: string;
  /** Stufe von außen — die einzige Quelle der Wahrheit. */
  snap: SheetSnap;
  /** Meldet die aktuelle Stufe (für Karten-Inset o. ä.). */
  onSnapChange?: (snap: SheetSnap) => void;
  /**
   * Erste Interaktion im Inhalt (Tippen oder Scrollen). Der Rückgabewert wird
   * derzeit nicht ausgewertet — der Klick läuft normal weiter.
   */
  onInteract?: () => boolean | void;
  /** Nutzer hat am Griff gezogen: neue Stufe nach dem Einrasten. */
  onSnapSettled?: (snap: SheetSnap) => void;
    /** Griff-Linie oben (nur wo sie gebraucht wird). */
  handle?: boolean;
  /**
   * Flaeche ohne Suchmaske (Meldungen): bei `full` bis unter die Kopfzeile,
   * nicht bis unter die Maske. Ohne das rechnete die Hoehe weiter mit
   * `--chrome-top` und liess oben 40 % des Bildschirms leer.
   */
  noMask?: boolean;
}) {
  const t = useT();

  // Höhe während des Ziehens (px). null = keine Geste aktiv.
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const drag = useRef<{ startY: number; startHeight: number; target: HTMLElement; bewegt: boolean } | null>(null);

  useEffect(() => {
    onSnapChange?.(snap);
  }, [snap, onSnapChange]);

  const dragging = dragHeight !== null;
  const height = dragging
    ? `${dragHeight}px`
    : snap === "full"
      ? /*
          Bis unter die Suchmaske, nicht bis unter die Topbar: `--chrome-top`
          ist die in TimetableApp gemessene Unterkante von Topbar plus Maske.
          Fehlt der Wert (Desktop, erste Messung), gilt der Fallback aus
          Topbarhoehe und Maske — vorher stand hier nur `--bar-height-mobile`,
          damit deckte das Blatt die Suchmaske zu.
        */
        /*
          Ohne Suchmaske (Meldungen): oben derselbe Abstand wie die Maske ihn
          unten zur Liste hat — 8 px plus die gemessene Unterkante von Topbar
          und Banner. `--chrome-top` gibt es dort nicht, weil keine Maske
          gemessen wird; deshalb Topbar + 8 px.
        */
        noMask
          ? /*
              Ohne Maske: Oberkante auf die der Suchmaske (8 px unter der
              Kopfzeile). Das ist der Abstand, den auch die Suchkarte zur
              Kopfzeile hat — das Blatt beginnt also dort, wo sonst das
              Formular anfaengt, mit derselben Luft nach oben (Wunsch 31.10.:
              „auf dieselbe Hoehe wie der obere Rand der Suchmaske, ohne
              kleben").
            */
            "calc(100dvh - var(--bar-height-mobile) - var(--banner-h, 0px) - 16px)"
          : "calc(100dvh - var(--chrome-top, calc(var(--bar-height-mobile) + 56px)) - 8px)"
      : `calc(var(--sheet-max-mobile) * ${SHEET_SNAP[snap]})`;

  // Pointer-Events am Griff: mousedown/touchstart deckt auch Browser ab, in
  // denen Pointer Events auf Leaflet-Overlays zickig sind. `setPointerCapture`
  // hält die Geste, wenn der Finger den Griff verlässt.
  function onHandlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    const target = event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    drag.current = {
      startY: event.clientY,
      startHeight: target.closest<HTMLElement>(SEL.dragSheet)?.getBoundingClientRect().height ?? 0,
      target,
      bewegt: false,
    };
  }

  function onHandlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    // Erst ab ein paar Pixeln ist es eine Zieh-Geste, nicht ein Tipp.
    if (Math.abs(event.clientY - drag.current.startY) > 4) drag.current.bewegt = true;
    const max = sheetDragLimit();
    const delta = drag.current.startY - event.clientY;
    const next = Math.min(max, Math.max(80, drag.current.startHeight + delta));
    setDragHeight(next);
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drag.current) return;
    const { target, bewegt } = drag.current;
    target.releasePointerCapture?.(event.pointerId);
    drag.current = null;

    /*
      Ein TIPP auf den Griff (keine Bewegung) schaltet zwischen den Stufen.
      Vorher tat er nichts: Der Griff sah bedienbar aus, war es aber nur beim
      Ziehen. Gemessen 07.12. — das Verbindungsdetail oeffnet jetzt ganz, und
      ohne Tipp kommt man mobil nur mit einer Zieh-Geste wieder auf `peek`.
    */
    if (!bewegt) {
      setDragHeight(null);
      const ziel = snap === "full" ? "peek" : "full";
      onSnapSettled?.(ziel);
      return;
    }

    const settled = dragHeight == null ? snap : nearestSnap(dragHeight);
    setDragHeight(null);
    if (settled !== snap) onSnapSettled?.(settled);
  }

  return (
    <div
      // Marker für die Overlay-Ebene: dieses Sheet fängt Klicks, alles andere
      // darüber bleibt für die Karte durchlässig.
      {...{ [MAP_OVERLAY]: "" }}
      className={cn(
        // Mobil: Bottom-Sheet mit Stufen, Desktop: unverändert (statisch im Layout)
        // `pointer-events-auto`: die Overlay-Ebene schaltet nur auf Klickdurchlass,
        // die Fläche selbst muss weiter bedienbar sein.
        // Gleiche Breite und Kanten wie die Suchkarte oben: 8 px Luft zum
        // Bildschirmrand, alle vier Ecken gerundet.
        /*
          `z-30`: alle Blätter liegen in einer Ebene. Es gibt keine eigene
          Maske mehr — früher lag hier ein `Overlay` bei `z-40`, und einzelne
          Aufrufstellen hoben ihr Blatt mit `!z-50` darüber. Das ist entfallen,
          damit jedes DragSheet gleich stapelt.
        */
        "fp-sheet pointer-events-auto fixed inset-x-2 bottom-2 z-30 flex flex-col overflow-hidden rounded-[var(--radius-sheet)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]",
        /*
          Desktop: statisch im Spaltenfluss. `md:w-full` + `md:min-w-0`:
          die Breite kommt vom Container, und die Huelle darf schrumpfen —
          sonst zwang ihre Min-Content-Breite die Karte breiter als die
          Spalte (abgeschnittene Preise bei schmalen Fenstern, 07.12.).
        */
        "md:static md:inset-x-auto md:bottom-auto md:h-auto md:w-full md:min-w-0 md:rounded-none md:bg-transparent md:shadow-none",
        className,
      )}
      style={{ height }}
      data-snap={snap}
      data-dragging={dragging ? "true" : undefined}
      data-testid={DRAG_SHEET_TESTID}
      // Interaktion an der Hülle abfangen: dort läuft jedes pointerdown durch,
      // egal welches Kind den Event sonst behandelt (Buttons, Zeilen, Scroller).
      onPointerDownCapture={(event) => {
        const target = event.target as HTMLElement;
        // Geste am Griff gehört dem Ziehen — nicht dem Aufziehen per Tipp.
        // Sonst würde jedes Anfassen des Griffs das Sheet per Tipp aufziehen und
        // die Ziehbewegung wäre schon nach dem ersten Pixel beendet.
        if (target.closest(SEL.dragHandle)) return;
        /*
          Aufziehen aus dem Inhalt: jeder Tipp unterhalb des Kopfes zählt, nicht
          nur auf markierten Zeilen. Vorher brauchte es ein `[data-sheet-lift]` —
          ein Tipp zwischen zwei Zeilen oder auf eine Überschrift tat dann
          nichts. Der Kopf (Titel, X, Aktualisieren) bleibt ausgenommen, dort
          liegt nichts zum Öffnen. Markierte Zeilen ziehen weiterhin zuerst.
        */
        /*
          Zeilen mit eigener Aktion (`data-sheet-row`) ziehen nicht auf. Sonst
          öffnet der Tipp das Sheet und die Zeilenaktion setzt es im selben
          Moment auf peek zurück — man sieht ein kurzes Aufblitzen.
        */
        if (target.closest(SEL.sheetRow)) return;
        const inBody = !target.closest(SEL.sheetHead);
        if (!target.closest(SEL.sheetLift) && !inBody) return;
        onInteract?.();
      }}
      onWheelCapture={() => onInteract?.()}
    >
      {/* Griff: Zierlinie, zugleich die Ziehfläche (nur mobil und nur wo gesetzt). */}
      {handle && (
        <div
          role="separator"
          aria-label={t("state.dragHandle")}
          aria-orientation="horizontal"
          className="flex h-5 shrink-0 cursor-grab touch-none items-center justify-center pt-1 active:cursor-grabbing md:hidden"
          data-testid={DRAG_HANDLE_TESTID}
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <span className="fp-sheet-handle h-1 w-10 rounded-full bg-[var(--line)]" />
        </div>
      )}
      {/*
        Erste Interaktion im Inhalt (Tippen oder Scrollen) meldet das Sheet nach
        außen. Capture-Phase, weil Knöpfe/Zeilen im Inhalt den pointerdown sonst
        selbst abfangen und das Sheet nichts merkt.
      */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden" onScrollCapture={onInteract}>
        {children}
      </div>
    </div>
  );
}

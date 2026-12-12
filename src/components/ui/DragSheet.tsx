"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/provider";
import { SHEET_SNAP, nearestSnap, sheetDragLimit, type SheetSnap } from "@/lib/sheetGeometry";
import { DRAG_HANDLE_TESTID, DRAG_SHEET_TESTID, MAP_OVERLAY, SEL } from "@/lib/sheetMarkers";

/** Kleinste Höhe beim Ziehen — darunter ist das Blatt nicht mehr bedienbar. */
const MIN_SHEET_HEIGHT = 80;

/**
 * Ab dieser Geschwindigkeit rastet ein Wisch in Ziehrichtung ein, egal wie
 * weit er gekommen ist (px/ms). Gleiche Schwelle wie Sonner/Vaul.
 */
const VELOCITY_SNAP = 0.11;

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
  const drag = useRef<{
    startY: number;
    startHeight: number;
    target: HTMLElement;
    bewegt: boolean;
    /** Zuletzt berechnete Höhe — ohne den rAF-Umweg, damit das Einrasten stimmt. */
    current: number;
    lastY: number;
    lastTime: number;
    /** px/ms, positiv = nach oben gezogen (Blatt wächst). */
    velocity: number;
    pending: number | null;
    frame: number | null;
  } | null>(null);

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
    // Zweiter Finger während einer laufenden Geste: ignorieren. Sonst
    // überschreibt er den Startpunkt und das Blatt macht einen Satz.
    if (drag.current) return;
    const target = event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    const startHeight = target.closest<HTMLElement>(SEL.dragSheet)?.getBoundingClientRect().height ?? 0;
    drag.current = {
      startY: event.clientY,
      startHeight,
      target,
      bewegt: false,
      current: startHeight,
      lastY: event.clientY,
      lastTime: performance.now(),
      velocity: 0,
      pending: null,
      frame: null,
    };
  }

  function onHandlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;

    const now = performance.now();
    const dt = Math.max(1, now - d.lastTime);
    d.velocity = (d.lastY - event.clientY) / dt;
    d.lastY = event.clientY;
    d.lastTime = now;

    // Erst ab ein paar Pixeln ist es eine Zieh-Geste, nicht ein Tipp.
    if (Math.abs(event.clientY - d.startY) > 4) d.bewegt = true;

    /*
      Über die Grenzen hinaus mit Widerstand statt harter Klemme: der Finger
      läuft weiter, das Blatt folgt gedämpft und höchstens 28 px mit. Beim
      Loslassen rastet es zurück — eine unsichtbare Wand fühlt sich kaputt an.
    */
    const max = sheetDragLimit();
    const raw = d.startHeight + (d.startY - event.clientY);
    const next =
      raw > max
        ? max + Math.min(28, (raw - max) * 0.25)
        : raw < MIN_SHEET_HEIGHT
          ? MIN_SHEET_HEIGHT - Math.min(28, (MIN_SHEET_HEIGHT - raw) * 0.25)
          : raw;

    d.current = next;
    d.pending = next;

    /*
      Ein React-Render pro `pointermove` ist bei 120–240 Hz Layout-Arbeit pro
      Event. rAF sammelt alles ein, was in einem Frame ankommt, und schreibt
      die Höhe einmal.
    */
    if (d.frame === null) {
      d.frame = requestAnimationFrame(() => {
        const aktiv = drag.current;
        if (!aktiv) return;
        aktiv.frame = null;
        if (aktiv.pending != null) setDragHeight(aktiv.pending);
      });
    }
  }

  function endDrag(event: ReactPointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    if (d.frame !== null) cancelAnimationFrame(d.frame);
    d.target.releasePointerCapture?.(event.pointerId);
    setDragHeight(null);

    /*
      Ein TIPP auf den Griff (keine Bewegung) schaltet zwischen den Stufen.
      Vorher tat er nichts: Der Griff sah bedienbar aus, war es aber nur beim
      Ziehen. Gemessen 07.12. — das Verbindungsdetail oeffnet jetzt ganz, und
      ohne Tipp kommt man mobil nur mit einer Zieh-Geste wieder auf `peek`.
    */
    if (!d.bewegt) {
      onSnapSettled?.(snap === "full" ? "peek" : "full");
      return;
    }

    /*
      Ein Wisch zählt über die Geschwindigkeit, nicht über die Strecke: ein
      kurzer, schneller Flick muss einrasten. 0,11 px/ms ist die Schwelle, die
      Sonner und Vaul für Momentum-Dismiss nutzen. Wer den Finger vor dem
      Loslassen stehen lässt, hat keinen Schwung mehr — dann entscheidet die
      Strecke.
    */
    const steht = performance.now() - d.lastTime > 80;
    const schnell = !steht && Math.abs(d.velocity) >= VELOCITY_SNAP;
    const ziel: SheetSnap = schnell
      ? d.velocity > 0
        ? "full"
        : "peek"
      : nearestSnap(d.current);

    if (ziel !== snap) onSnapSettled?.(ziel);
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

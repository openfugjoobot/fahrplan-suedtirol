"use client";

import type { ReactNode } from "react";
import { DragSheet } from "@/components/ui/DragSheet";
import type { SheetSnap } from "@/lib/sheetGeometry";
import { MAP_OVERLAY } from "@/lib/sheetMarkers";

/**
 * Der Fahrtbegleiter als Vollansicht: mobil ein Blatt, auf dem Desktop eine
 * Spalte links (die Karte bleibt rechts sichtbar).
 *
 * Stand vorher als JSX-Block in `TimetableApp`. Eigene Datei, weil die
 * Entscheidung „Blatt oder Spalte" zum Begleiter gehört und nicht zum
 * Aufrufer — der liefert nur Inhalt und Stufe.
 */
export function CompanionOverlay({
  open,
  isMobile,
  snap,
  onSheetTouch,
  onSnapChange,
  children,
}: {
  open: boolean;
  isMobile: boolean;
  snap: SheetSnap;
  /** Blatt berührt: die Suchkarte weicht (derselbe Griff wie bei den Sheets). */
  onSheetTouch: () => void;
  onSnapChange: (snap: SheetSnap) => void;
  /** Die Ansicht selbst (`CompanionView`). */
  children: ReactNode;
}) {
  if (!open) return null;

  if (isMobile) {
    return (
      <DragSheet
        snap={snap}
        onSheetTouch={onSheetTouch}
        onSnapChange={onSnapChange}
        onSnapSettled={onSnapChange}
        noMask
        handle
        className="z-40"
      >
        {/* Der Griff ist ein eigenes Flex-Kind; `flex-1` gibt dem Sheet
            genau die Resthoehe, sonst ragte es um die Griffhoehe hinaus. */}
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </DragSheet>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-0 z-40">
      <div
        {...{ [MAP_OVERLAY]: "" }}
        className="pointer-events-auto absolute bottom-4 left-6 top-4 flex w-[420px] max-w-[calc(100vw-480px)] min-h-0 min-w-0 flex-col"
      >
        {children}
      </div>
    </div>
  );
}

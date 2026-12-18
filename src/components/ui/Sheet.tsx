"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { SHEET_BODY } from "@/lib/sheetMarkers";
import { useDialog } from "./useDialog";

/**
 * Gemeinsame Fläche für Ergebnisliste und Verbindungsdetails.
 *
 * Desktop: Karte mit gerundeten Ecken und fester Breite, Höhe im Fenster.
 * Mobil: Bottom-Sheet mit runden Oberkanten, das die verfügbare Höhe füllt.
 * Beide Ansichten nutzen dadurch dieselbe Hülle — nur der Inhalt unterscheidet
 * sich. Die Positionierung übernimmt weiterhin der Aufrufer in TimetableApp.
 */
export function Sheet({
  children,
  className,
  ariaLabel,
  role,
  modal = true,
  onClose,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  ariaLabel?: string;
  role?: "dialog";
  /**
   * Blockiert die Fläche die Seite? Nur dann wandert der Fokus hinein und
   * bleibt darin. Das Detail auf dem Desktop steht neben der Liste und ist
   * bewusst NICHT modal — man muss zwischen beiden wechseln können.
   */
  modal?: boolean;
  /** Escape schließt. Wird der Dialog geschlossen, geht der Fokus zurück. */
  onClose?: () => void;
} & React.HTMLAttributes<HTMLElement>) {
  const ref = useDialog({ aktiv: role === "dialog", modal: role === "dialog" && modal, onClose });
  return (
    <section
      ref={ref}
      role={role}
      aria-label={ariaLabel}
      aria-modal={role === "dialog" && modal ? true : undefined}
      // Fokus-Auffangstelle, falls im Dialog nichts Fokussierbares liegt.
      tabIndex={role === "dialog" ? -1 : undefined}
      {...rest}
      className={cn(
        "flex max-h-full w-full min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--surface)] shadow-[var(--shadow-sheet)]",
        // Mobil: innen randlos, der DragSheet-Rahmen liefert die runden Kanten
        "h-full rounded-none",
        /*
          Desktop: eigenständige Karte mit vollem Radius. Die BREITE kommt vom
          Spalten-Container (Suchliste/Detail/Preise), nicht mehr aus einer
          festen 420: bei schmalen Fenstern lief eine 420-px-Karte aus der
          Spalte heraus und wurde hart abgeschnitten (gemeldet 07.12.).
          `min-w-0` erlaubt es der Karte, den Inhalt zu kürzen.
        */
        "md:h-auto md:max-h-full md:w-full md:rounded-[var(--radius-sheet)]",
        className,
      )}
    >
      {children}
    </section>
  );
}

/** Kopfzeile eines Sheets: Titelblock links, Aktionen rechts. */
export function SheetHeader({
  children,
  className,
  bordered = true,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  /** Trennlinie unter dem Kopf. Der Fahrtbegleiter kommt ohne aus. */
  bordered?: boolean;
} & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-2 px-3 py-2.5",
        bordered && "border-b border-[var(--line)]",
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  );
}

/**
 * Scrollbarer Inhaltsbereich — eine Regel für beide Sheets.
 *
 * `tabIndex={0}`: ohne das ist der Bereich per Tastatur nicht erreichbar
 * (WCAG 2.1.1 — axe-Regel `scrollable-region-focusable`). Das gilt besonders
 * für die Abfahrtsliste, deren Zeilen selbst keine Bedienelemente sind.
 */
export function SheetBody({
  children,
  className,
  ...rest
}: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      tabIndex={0}
      // Markiert den Scroller: Inhalte holen damit ihre Position ins Bild,
      // ohne dass die Seite selbst mitscrollt.
      {...{ [SHEET_BODY]: "" }}
      className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", className)}
      {...rest}
    >
      {children}
    </div>
  );
}

/** Fußzeile mit Aktionen (Paging). */
export function SheetFooter({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("border-t border-[var(--line)] p-2", className)}>{children}</div>;
}

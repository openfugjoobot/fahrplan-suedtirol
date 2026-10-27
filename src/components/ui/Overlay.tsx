"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Die eine Maske für alles, was sich über die Karte legt.
 *
 * Vorher baute jedes Blatt seine Fläche selbst: Filter und Fahrpreise hatten
 * einen eigenen `fixed inset-0 bg-black/30`-Wrapper mit eigenem Klick-Handler
 * und eigenem `z-50`, während Liste, Detail und Meldungen ohne Abdunklung
 * dastanden. Zwei Blätter lagen dadurch unterschiedlich tief, obwohl beide
 * „ganz oben" sein wollten.
 *
 * Jetzt gilt: `role="dialog"` + `aria-label`, ein Scrim, ein Klick-Handler,
 * eine Escape-Behandlung, ein Z-Layer (`z-40`, unter dem Banner bei `z-50`),
 * und das Hintergrund-Scrollen ruht, solange die Maske offen ist.
 *
 * `data-map-overlay` sitzt auf der Maske, nicht mehr am einzelnen Blatt: in
 * TimetableApp fängt nur diese Fläche Klicks ab, alles andere bleibt
 * klickdurchlässig für die Karte.
 */
export function Overlay({
  children,
  ariaLabel,
  onClose,
  className,
  scrim = true,
  testId = "overlay-scrim",
}: {
  children: ReactNode;
  /** Name des Dialogs für Screenreader — übersetzt, nie der englische Schlüssel. */
  ariaLabel: string;
  onClose: () => void;
  className?: string;
  /** `false` für Blätter, die ohne Abdunklung stehen sollen (Karte bleibt sichtbar). */
  scrim?: boolean;
  testId?: string;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);

    /*
      Das Hintergrund-Scrollen ruht: auf dem Telefon zog sonst die Karte unter
      dem Blatt weg, wenn man am Ende der Liste weiterscrollte. Der alte Wert
      wird zurückgegeben, statt pauschal `""` zu setzen — sonst überschreibt
      ein schließendes Blatt die Sperre eines noch offenen.
    */
    const vorher = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = vorher;
    };
  }, [onClose]);

  return (
    <div
      data-map-overlay=""
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      className={cn(
        "pointer-events-auto fixed inset-0 z-40 flex flex-col",
        scrim && "bg-[var(--scrim)]",
        className,
      )}
      // Nur die Fläche selbst schließt: der Inhalt ist ein Kind, ein Klick
      // darauf hat ein anderes Ziel und läuft weiter.
      data-testid={testId}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {children}
    </div>
  );
}

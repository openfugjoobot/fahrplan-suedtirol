"use client";

import type { ReactNode } from "react";

/**
 * Auf-/Zuklapp-Bereich mit Animation (`grid-template-rows` 0fr -> 1fr).
 *
 * Zugeklappt ist der Inhalt `inert` und `aria-hidden`: das Ausblenden ist
 * sonst nur visuell — Screenreader lesen den Text trotzdem vor, und Links
 * darin bleiben per Tab erreichbar. Gleiches Muster wie `.fp-mask-extra` in
 * der Suchmaske.
 */
export function Disclosure({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div
      className="fp-disclosure"
      data-open={open ? "true" : "false"}
      inert={!open || undefined}
      aria-hidden={!open || undefined}
    >
      {children}
    </div>
  );
}

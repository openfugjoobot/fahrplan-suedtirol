"use client";

import { useT } from "@/i18n/provider";
import { RouteMotif } from "@/components/ui/RouteMotif";

/**
 * Ladezustand der Kartenflaeche: Routenlinie plus „Karte laedt …".
 *
 * Zwei Stellen zeigen ihn, damit der Uebergang keine Luecke hat: solange der
 * MapLibre-Chunk laedt (`dynamic(..., { loading })` in `TimetableApp`) und
 * bis die Karte ihr erstes Bild gezeichnet hat (`useMapFirstPaint`, Freigabe
 * bei `load`). Alles Weitere — Kacheln, Schriften, Haltestellen — laeuft
 * sichtbar nach, statt hinter einem Platzhalter zu warten.
 *
 * Das Motiv ist dasselbe wie auf der Landing Page (`RouteMotif`), nicht der
 * allgemeine Kreisel: der Uebergang von der Vorschau in die Auskunft soll
 * nicht die Sprache wechseln.
 *
 * `pointer-events-none`: der Platzhalter verdeckt die Karte, nimmt ihr aber
 * keine Klicks weg. Massstab, Attribution und die MapLibre-Knoepfe bleiben
 * darueber sichtbar (eigene Ebene, `z-index: 2`); das ist Absicht — die
 * Attribution gehoert zur Karte, auch wenn sie noch laedt.
 */
export function MapLoading() {
  const t = useT();
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute inset-0 z-[2] flex flex-col items-center justify-center gap-3.5 bg-[var(--canvas)] text-[var(--ink-muted)]"
    >
      <RouteMotif className="route-motif--gross" />
      <span className="text-[0.8125rem]">{t("map.loading")}</span>
    </div>
  );
}

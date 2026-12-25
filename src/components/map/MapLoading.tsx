"use client";

import { useT } from "@/i18n/provider";
import { Spinner } from "@/components/ui/Spinner";

/**
 * Ladezustand der Kartenflaeche: Kreisel plus „Karte laedt …".
 *
 * Zwei Stellen zeigen ihn, damit der Uebergang keine Luecke hat: solange der
 * MapLibre-Chunk laedt (`dynamic(..., { loading })` in `TimetableApp`) und
 * solange die Karte noch kein Strassenbild gezeichnet hat
 * (`useMapFirstPaint` in `MapView`). Vorher endete der erste Platzhalter in
 * dem Moment, in dem MapLibre das Canvas aufbaute — danach stand die Flaeche
 * 2–4 s einfarbig da und sah kaputt aus (gemessen 25.12.).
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
      className="pointer-events-none absolute inset-0 z-[2] flex flex-col items-center justify-center gap-3 bg-[var(--canvas)] text-[var(--ink-muted)]"
    >
      <Spinner />
      <span className="text-[0.8125rem]">{t("map.loading")}</span>
    </div>
  );
}

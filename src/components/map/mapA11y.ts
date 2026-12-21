import type * as ml from "maplibre-gl";

/**
 * Kartenzubehör aus dem Accessibility-Baum nehmen.
 *
 * Maßstab, Attribution (Protomaps/OpenStreetMap) und die eingebauten
 * MapLibre-Knöpfe sind reine Sichtinformationen. Screenreader sollen sie nicht
 * vorlesen — die Haltestellen und Fahrzeuge liegen ohnehin auf der Leinwand und
 * sind für sie über Suchmaske, Liste und Favoriten erreichbar.
 *
 * `aria-hidden` allein reicht nicht: `summary`, Links und Knöpfe der
 * Attribution bleiben sonst per Tastatur erreichbar und tauchen als namenlose
 * Ziele auf. Sie fliegen deshalb mit aus der Tab-Reihenfolge. Zeigerbedienung
 * (Maus/Touch) bleibt unangetastet — die Attribution ist weiter sichtbar und
 * anklickbar.
 */
export function hideMapFurniture(map: ml.Map): void {
  const canvas = map.getCanvas();
  canvas.setAttribute("aria-hidden", "true");
  canvas.tabIndex = -1;

  const container = map.getContainer();
  const zubehoer = container.querySelectorAll<HTMLElement>(
    // Maßstab, Attribution, eingebaute Knopfgruppen (Zoom/Kompass).
    ".maplibregl-ctrl-scale, .maplibregl-ctrl-attrib, .maplibregl-ctrl-group",
  );
  for (const element of zubehoer) {
    element.setAttribute("aria-hidden", "true");
    for (const fokus of element.querySelectorAll<HTMLElement>(
      "a, button, summary, input, select, textarea, [tabindex]",
    )) {
      fokus.tabIndex = -1;
    }
  }
}

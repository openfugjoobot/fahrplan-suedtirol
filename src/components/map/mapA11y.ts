import type * as ml from "maplibre-gl";

/**
 * Maßstab und Attribution aus dem Accessibility-Baum nehmen.
 * Die Kartenknöpfe (Zoom, Kompass, Standort) bleiben drin: es sind MapLibres
 * echte, beschriftete Controls. `aria-hidden` allein reicht für die
 * Attribution nicht — `summary` und Links bleiben sonst per Tastatur
 * erreichbar. MapLibre baut sie bei jedem Stil neu auf, deshalb zieht ein
 * Beobachter die Härtung nach.
 */
export function hideMapFurniture(map: ml.Map): void {
  const canvas = map.getCanvas();
  canvas.setAttribute("aria-hidden", "true");
  canvas.tabIndex = -1;

  const container = map.getContainer();
  // Maßstab und Attribution; die Knopfgruppen bleiben bewusst aussen vor.
  const ZUBEHOER = ".maplibregl-ctrl-scale, .maplibregl-ctrl-attrib";
  const FOKUS = "a, button, summary, input, select, textarea, [tabindex]";

  const haerten = (wurzel: ParentNode) => {
    for (const element of wurzel.querySelectorAll<HTMLElement>(ZUBEHOER)) {
      element.setAttribute("aria-hidden", "true");
      for (const fokus of element.querySelectorAll<HTMLElement>(FOKUS)) {
        fokus.tabIndex = -1;
      }
    }
  };

  haerten(container);

  const observer = new MutationObserver((eintraege) => {
    for (const eintrag of eintraege) {
      const ziel = eintrag.target as Element | null;
      // Nur eingreifen, wenn ein Zubehoer-Kasten selbst umgebaut wurde.
      if (!ziel?.closest?.(ZUBEHOER) && !ziel?.querySelector?.(ZUBEHOER)) continue;
      haerten(container);
      return;
    }
  });
  observer.observe(container, { childList: true, subtree: true });
  map.once("remove", () => observer.disconnect());
}

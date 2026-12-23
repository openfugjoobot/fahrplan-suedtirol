import type * as ml from "maplibre-gl";

/**
 * Kartenzubehör aus dem Accessibility-Baum nehmen.
 *
 * Maßstab und Attribution (Protomaps/OpenStreetMap) sind reine
 * Sichtinformationen. Screenreader sollen sie nicht vorlesen — die
 * Haltestellen und Fahrzeuge liegen ohnehin auf der Leinwand und sind für sie
 * über Suchmaske, Liste und Favoriten erreichbar.
 *
 * **Die Kartenknöpfe gehören NICHT dazu.** Zoom, Kompass und Standort sind
 * MapLibres eigene Controls (`useMapControls`) und echte, beschriftete
 * Buttons — sie bleiben im Accessibility-Baum und in der Tab-Reihenfolge.
 * Solange die App eine nachgebaute Knopfreihe ohne Namen hatte, war das anders
 * (Wunsch 21.12.); mit der nativen Bedienung ist es hinfällig.
 *
 * `aria-hidden` allein reicht für den Rest nicht: `summary`, Links und Knöpfe
 * der Attribution bleiben sonst per Tastatur erreichbar und tauchen als
 * namenlose Ziele auf. Sie fliegen deshalb mit aus der Tab-Reihenfolge.
 * Zeigerbedienung (Maus/Touch) bleibt unangetastet — die Attribution ist
 * weiter sichtbar und anklickbar.
 *
 * **Nachhalten ist Pflicht, nicht Kür:** MapLibre baut die Attribution erst
 * beim Laden des Stils auf (kompakt: als `<details>` mit `<summary>` und
 * Links) und schreibt sie bei jedem neuen Layer neu. Ein einmaliger Durchlauf
 * zur Bauzeit sah nur das leere Gerüst; danach stand der
 * OpenStreetMap-Link wieder in der Tab-Reihenfolge, mitten in einem
 * `aria-hidden`-Baum (axe `aria-hidden-focus`, gefunden 22.12. auf der Landing
 * Page). Deshalb ein Beobachter, der die Härtung nachzieht und mit der Karte
 * wieder verschwindet.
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

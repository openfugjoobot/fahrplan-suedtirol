import type { MapLibreEvent, MapMouseEvent } from "maplibre-gl";
import { createRoot, type Root } from "react-dom/client";
import { createElement } from "react";

import { parseCoords } from "@/lib/coords";
import type { TFunction } from "@/i18n/provider";
import type { Locale } from "@/i18n/config";
import { StopPopupCard } from "./StopPopupCard";
import type { MapStop } from "./toMapStops";

/**
 * Haltestellen-Popup: derselbe React-Baum wie in der Leaflet-Variante.
 *
 * Warum ein eigenes Root: MapLibre gibt einem Popup nur einen DOM-Knoten.
 * Der Inhalt ist `StopPopupCard` mit Abfahrten und Start/Ziel — ein React-
 * Baum, der einen Provider (Sprache) braucht und deshalb mit `createRoot`
 * eingehängt wird, genau wie bei Leaflet.
 *
 * Der Doppelrender-Fehler der Leaflet-Variante kam nicht vom Root selbst,
 * sondern von ZWEI Ladepfaden (click-Handler plus `popupopen`), die beide
 * dasselbe Element befüllten. Hier gibt es genau einen Weg: beim Öffnen wird
 * das Root neu erzeugt und beim Schließen abgebaut (`closePopupRoot`).
 */

export interface PopupHandle {
  /** Schließt Popup und React-Root. Mehrfach aufrufbar. */
  close: () => void;
}

/**
 * Öffnet den Inhalt in einem Knoten, der schon im Popup hängt.
 *
 * `label` und `locale` kommen von außen: der Popup-Inhalt liegt außerhalb des
 * React-Baums der Karte und hätte sonst keinen Provider.
 */
export function mountPopup(
  el: HTMLElement,
  stop: MapStop,
  options: {
    label: TFunction;
    locale: Locale;
    onPick: (kind: "start" | "target", stop: MapStop) => void;
  },
): Root {
  const root = createRoot(el);
  root.render(
    createElement(StopPopupCard, {
      stop,
      label: options.label,
      locale: options.locale,
      onPick: (kind: "start" | "target") => options.onPick(kind, stop),
    }),
  );
  return root;
}

/**
 * Haltestelle unter dem Zeiger — nur Einzelpunkte, keine Cluster.
 *
 * Liest auch `lat`/`lon` mit: das Popup braucht keine Koordinate (MapLibre
 * setzt es an `lngLat`), aber der Aufrufer will den Punkt vielleicht später
 * weiterverwenden.
 */
export function stopAtPoint(
  features: Array<{ properties?: unknown }>,
): (MapStop & { lat: number; lon: number }) | null {
  for (const feature of features) {
    const props = feature.properties as Record<string, unknown> | undefined;
    if (!props || typeof props.id !== "string") continue;
    const lat = Number(props.lat);
    const lon = Number(props.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    return {
      id: props.id,
      name: String(props.name ?? ""),
      place: String(props.place ?? ""),
      mot: typeof props.mot === "string" ? props.mot : undefined,
      lat,
      lon,
    };
  }
  return null;
}

/** Klickpunkt der Karte. */
export function pointOf(event: MapMouseEvent | MapLibreEvent<MouseEvent>): {
  lat: number;
  lon: number;
} {
  const e = event as MapMouseEvent;
  return { lat: e.lngLat.lat, lon: e.lngLat.lng };
}

/** "lon,lat" pruefen, ohne die Konvention an drei Stellen zu wiederholen. */
export function coordsOf(value: string | null | undefined) {
  return parseCoords(value);
}

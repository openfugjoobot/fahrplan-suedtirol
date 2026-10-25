import type { Layer, LayerGroup } from "leaflet";
import { platformKind, platformLabel, type Platform, type PlatformKind } from "@/domain/stop";
import { motColorValue, token } from "./mapLayer";
import { parseCoords } from "@/lib/coords";
import type { MotKind } from "@/components/ui/mot";
import type { MapStop } from "./toMapStops";

/**
 * Eigene Ebene über den Haltestellen (600) und unter dem eigenen Standort
 * (650): die Steige dürfen die Haltestellenpunkte nicht verdecken, aber auch
 * nicht über den Standortpunkt laufen. Das Popover liegt bei 700 und bleibt
 * damit immer obenauf — es verdeckt höchstens eine punktierte Linie.
 */
export const PLATFORM_PANE = "platform";
/*
  Unter den Haltestellen (630): das Haltestellen-Objekt muss über den Steigen
  liegen — vorher war es umgekehrt und der Punkt verschwand hinter den Kugeln.
*/
export const PLATFORM_PANE_Z = 620;

/**
 * Ab dieser Stufe werden Steige gezeigt. Weiter draußen liegen die Kugeln nur
 * noch übereinander und bleiben bei JEDER Stufe sichtbar — deshalb aus.
 */
export const PLATFORM_MIN_ZOOM = 16;

/** Eigene Ebene für die aktiven Haltestellen (Start/Ziel): über den Steigen. */
export const ACTIVE_PANE = "activeStop";
export const ACTIVE_PANE_Z = 640;

/** Gattung des Steigs auf die Verkehrsmittel-Gattung abbilden (Farbe/Symbol). */
const KIND_MOT: Record<PlatformKind, MotKind> = {
  bus: "bus",
  train: "train",
  cableway: "cableway",
  walk: "walk",
  // Unbekannter Code: neutral grau, keine erfundene Gattung.
  unknown: "walk",
};

const KIND_LABEL: Record<PlatformKind, "map.platformTrain" | "map.platformBus" | "map.platformCable" | "map.platform" | "map.walk"> = {
  bus: "map.platformBus",
  train: "map.platformTrain",
  cableway: "map.platformCable",
  walk: "map.walk",
  unknown: "map.platform",
};

function pinColor(kind: PlatformKind): string {
  return kind === "unknown" ? token("--ink-muted") : motColorValue(KIND_MOT[kind]);
}

/**
 * Steig-Symbol: Kugel in der Gattungsfarbe. Mit Namen steht das Kürzel darin
 * („C“, „1“) — ohne Namen bleibt es eine leere Kugel, wie gewünscht.
 * Die Symbole sind bewusst NICHT interaktiv: sie sollen weder den bestehenden
 * Haltestellen-Popover öffnen noch Tipps auf die Karte schlucken.
 */
function pinIcon(L: typeof import("leaflet"), kind: PlatformKind, label: string | null) {
  const color = pinColor(kind);
  const named = label !== null;
  const size = named ? 18 : 8;
  const html = named
    ? `<span class="platform-pin" style="--pin:${color}"><span class="platform-pin__label">${label}</span></span>`
    : `<span class="platform-pin platform-pin--bare" style="--pin:${color}"></span>`;
  return L.divIcon({
    className: "platform-pin-hit",
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

/**
 * Zeichnet die Steige EINER Haltestelle: pro Steig eine dünn punktierte Linie
 * von der Haltestelle zum Steig und dort das Symbol. Wird für jede neu
 * gezeigte Haltestelle neu aufgebaut (`clearLayers`), damit sich Ebene und
 * Zustand nicht auseinanderentwickeln.
 */
export function drawPlatforms(
  L: typeof import("leaflet"),
  group: LayerGroup,
  stop: MapStop,
  platforms: Platform[],
  /* Uebersetzungsfunktion — der Titel braucht die Sprache des Nutzers. */
  label: (key: "map.platformTrain" | "map.platformBus" | "map.platformCable" | "map.platform" | "map.walk") => string,
): void {
  group.clearLayers();
  if (!platforms.length) return;

  const layers: Layer[] = [];
  const seen = new Set<string>();

  for (const platform of platforms) {
    const coords = parseCoords(platform.coords);
    if (!coords) continue;
    // Dieselbe Stelle doppelt (z. B. leerer Name und „-") nicht zweimal malen.
    const key = `${coords.lat.toFixed(6)},${coords.lon.toFixed(6)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const kind = platformKind(platform.area);
    layers.push(
      L.polyline(
        [
          [stop.lat, stop.lon],
          [coords.lat, coords.lon],
        ],
        {
          pane: PLATFORM_PANE,
          interactive: false,
          weight: 1,
          color: token("--ink-muted"),
          opacity: 0.45,
          dashArray: "1 6",
        },
      ),
      L.marker([coords.lat, coords.lon], {
        icon: pinIcon(L, kind, platformLabel(platform.name)),
        pane: PLATFORM_PANE,
        interactive: false,
        keyboard: false,
        alt: "",
        title: `${label(KIND_LABEL[kind] as Parameters<typeof label>[0])} ${platformLabel(platform.name) ?? ""}`.trim(),
      }),
    );
  }

  for (const layer of layers) group.addLayer(layer);
}

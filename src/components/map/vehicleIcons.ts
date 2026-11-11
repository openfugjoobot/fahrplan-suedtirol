import type * as ml from "maplibre-gl";

import { LUCIDE_ICONS } from "@/components/ui/lucide";
import { VEHICLE_ICON_BUS, VEHICLE_ICON_TRAIN } from "./vehiclesLayers";

/**
 * Symbolbilder für die Fahrzeug-Layer.
 *
 * Die Pfade kommen aus `lucide.ts` (dieselben Icons wie `Icon`), damit kein
 * zweiter Icon-Satz ins Repo wandert und das Fahrzeug in Liste und Karte
 * gleich aussieht.
 *
 * Warum Canvas: MapLibre braucht ein Rasterbild (oder SDF). Ein SVG-Data-URL
 * lädt asynchron und ist bei hohem Zoom unscharf; hier wird direkt in
 * Gerätepixelauflösung gezeichnet und das `pixelRatio` mitgegeben.
 *
 * Der Rand wird in Weiß gezeichnet und der Punkt selbst weiß gefüllt, damit
 * die Füllung über `icon-color` in jedem Theme gefärbt werden kann.
 */

/** Kantenlänge in CSS-Pixeln; der Halo-Layer darunter ist 22 px breit. */
const SIZE = 16;
const SVG_NS = "http://www.w3.org/2000/svg";

function drawIcon(markup: string, color: string, stroke: string): HTMLCanvasElement {
  const ratio = typeof window !== "undefined" && window.devicePixelRatio ? Math.min(window.devicePixelRatio, 2) : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(SIZE * ratio);
  canvas.height = Math.round(SIZE * ratio);

  const context = canvas.getContext("2d");
  if (!context) return canvas;
  context.scale(canvas.width / 24, canvas.height / 24);

  const svg = `<svg xmlns="${SVG_NS}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`;
  const image = new Image();
  // Synchron zeichnen, wenn der Browser das Data-URL schon dekodiert hat;
  // sonst beim Laden — bis dahin bleibt das Bild leer und wird vom Layer wie
  // ein fehlendes Icon behandelt, nicht als Fehler.
  image.onload = () => {
    context.save();
    context.shadowColor = stroke;
    context.shadowBlur = 3;
    context.drawImage(image, 0, 0, 24, 24);
    context.restore();
    context.drawImage(image, 0, 0, 24, 24);
  };
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  return canvas;
}

export function addVehicleImages(map: ml.Map, color: { bus: string; train: string; halo: string }): void {
  for (const [name, markup, tint] of [
    [VEHICLE_ICON_BUS, LUCIDE_ICONS["bus-front"], color.bus],
    [VEHICLE_ICON_TRAIN, LUCIDE_ICONS["train-front"], color.train],
  ] as const) {
    if (map.hasImage(name)) continue;
    // MapLibre nimmt Canvas zur Laufzeit an; die Typen nennen nur HTMLImageElement.
    map.addImage(name, drawIcon(markup, tint, color.halo) as unknown as HTMLImageElement, {
      pixelRatio: 1,
    });
  }
}

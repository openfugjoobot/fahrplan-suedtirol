import type * as ml from "maplibre-gl";

import { LUCIDE_ICONS } from "@/components/ui/lucide";
import { VEHICLE_ICON_BUS, VEHICLE_ICON_TRAIN } from "./vehiclesLayers";

/**
 * Symbolbilder für die Fahrzeug-Layer.
 *
 * Die Pfade kommen aus `lucide.ts` (dieselben Icons wie `Icon`), damit kein
 * zweiter Icon-Satz ins Repo wandert und das Fahrzeug in Liste und Karte gleich
 * aussieht.
 *
 * Warum Canvas: MapLibre braucht ein Rasterbild (oder SDF). Ein SVG-Data-URL
 * lädt asynchron und ist bei hohem Zoom unscharf; hier wird direkt in
 * Gerätepixelauflösung gezeichnet und das `pixelRatio` mitgegeben.
 *
 * WICHTIG (`RangeError: mismatched image size`, gemessen 11.11.): MapLibre
 * liest das Bild beim Hochladen als WebGL-Textur und verlangt dabei eine
 * POTENZ-ZWEI-Kante (…32, 64, 128, 256…) — ein 16-px-Canvas ergab
 * „expected: 0" und riss den Kartenaufbau mit. Deshalb wird in 32 px
 * gezeichnet (`PIXELS`), die Anzeigegröße kommt über `icon-size`.
 *
 * Gemalt wird direkt mit `Path2D` (die Lucide-Pfade sind SVG-Pfaddaten, die
 * Path2D versteht), ohne asynchrones `img.onload`: der Canvas ist beim
 * `addImage` fertig bemalt.
 */

/** Kantenlänge in Pixeln — Potenz zwei, sonst lehnt MapLibre die Textur ab. */
const SIZE = 32;
/** Lucide zeichnet in einem 24er-Feld. */
const VIEWBOX = 24;

/** Die `d`-Attribute der Pfade eines Lucide-Icons, in Reihenfolge. */
function pathData(markup: string): string[] {
  return [...markup.matchAll(/d="([^"]+)"/g)].map((match) => match[1]);
}

/**
 * Kreise und Rechtecke im Lucide-Markup (z. B. Radkreise beim Bus) sind keine
 * Pfade. Sie werden hier als Pfade ausgedrückt, damit Path2D alles malt.
 */
function shapes(markup: string): Path2D[] {
  const out = pathData(markup).map((d) => new Path2D(d));
  for (const match of markup.matchAll(/<circle[^>]*cx="([\d.]+)"[^>]*cy="([\d.]+)"[^>]*r="([\d.]+)"/g)) {
    const circle = new Path2D();
    circle.arc(Number(match[1]), Number(match[2]), Number(match[3]), 0, Math.PI * 2);
    out.push(circle);
  }
  return out;
}

/**
 * Zeichnet die Pfade in 32 px und gibt das PNG als Data-URL zurück.
 *
 * Der Umweg über ein echtes Bild statt eines Canvas ist Absicht: MapLibre
 * kopiert die Pixel beim Hochladen, und ein Canvas, den der Browser auf die
 * GPU schiebt, ließ das im Test mit „mismatched image size" scheitern
 * (gemessen 11.11.). `drawIcon` ist rein; geladen wird im Aufrufer.
 */
function drawIcon(paths: Path2D[], color: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;

  const context = canvas.getContext("2d");
  if (!context) return "";

  context.scale(SIZE / VIEWBOX, SIZE / VIEWBOX);
  // Etwas Innenabstand, sonst klebt der Halo am Bildrand und wird beschnitten.
  context.translate(VIEWBOX * 0.04, VIEWBOX * 0.04);
  context.scale(0.92, 0.92);
  context.lineWidth = 2.4;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = color;
  // Halo in Weiß: hält das Symbol auf dunklen wie hellen Karten lesbar.
  context.shadowColor = "rgba(255,255,255,0.9)";
  context.shadowBlur = 2.5;

  for (const pass of [0, 1]) {
    for (const path of paths) {
      if (pass === 1) context.shadowBlur = 0;
      context.stroke(path);
    }
  }
  return canvas.toDataURL("image/png");
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("vehicle icon"));
    image.src = src;
  });
}

export async function addVehicleImages(
  map: ml.Map,
  color: { bus: string; train: string },
): Promise<void> {
  await Promise.all(
    (
      [
        [VEHICLE_ICON_BUS, LUCIDE_ICONS["bus-front"], color.bus],
        [VEHICLE_ICON_TRAIN, LUCIDE_ICONS["train-front"], color.train],
      ] as const
    ).map(async ([name, markup, tint]) => {
      if (map.hasImage(name)) return;
      const image = await loadImage(drawIcon(shapes(markup), tint));
      // Die Karte kann in der Zwischenzeit abgebaut sein (Seitenwechsel).
      if (map.hasImage(name)) return;
      map.addImage(name, image, { pixelRatio: 1 });
    }),
  );
}

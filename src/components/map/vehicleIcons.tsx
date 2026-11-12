import type * as ml from "maplibre-gl";

import { LUCIDE_ICONS } from "@/components/ui/lucide";
import { LINE_LABEL_PREFIX, VEHICLE_ICON_BUS, VEHICLE_ICON_TRAIN } from "./vehiclesLayers";

/**
 * Symbole für die Fahrzeug-Layer — aus den Lucide-Pfaden gemalt.
 *
 * Dieselben Icons wie `Icon`, damit das Fahrzeug in Liste und Karte gleich
 * aussieht und kein zweiter Icon-Satz ins Repo wandert.
 *
 * Warum Canvas → PNG → Bild statt Canvas direkt an `addImage`: MapLibre kopiert
 * die Pixel beim Hochladen der Textur, und ein Canvas scheiterte dabei mit
 * „RangeError: mismatched image size" (Headless-Test, 11.11.). Das dekodierte
 * Bild geht durch. Die Kante ist eine Potenz zwei (32 px), das verlangt die
 * Textur; angezeigt wird 16 px über `icon-size` in `vehiclesLayers`.
 */

/** Kantenlänge in Pixeln — Potenz zwei. */
const SIZE = 32;
/** Lucide zeichnet in einem 24er-Feld. */
const VIEWBOX = 24;

export type IconId = string;

/** Welche Grundformen ein Icon enthält — für Tests und Doku. */
export const LUCIDE_IDS: Record<"bus" | "train-front", IconId[]> = {
  // `bus`, nicht `bus-front`: `motIcon` in `ui/mot.ts` zeichnet fuer Busse das
  // `bus`-Icon. Das andere Symbol zeigte einen anderen Bus als Liste, Filter
  // und Einstellungen (gemeldet 12.11.).
  bus: idsOf(LUCIDE_ICONS.bus),
  "train-front": idsOf(LUCIDE_ICONS["train-front"]),
};

function idsOf(markup: string): IconId[] {
  const ids: IconId[] = [];
  // `[^>]*` statt `[^>]*?`: nicht-greedy bleibt am letzten Zeichen des
  // Attributs stehen und trifft dann nicht mehr das `>`. Die Tag-Namen sind
  // disjunkt, deshalb ist greedy hier eindeutig.
  for (const match of markup.matchAll(/<(\w+)[^>]*>/g)) {
    const [, tag] = match;
    if (tag === "path" || tag === "rect" || tag === "circle" || tag === "line") ids.push(`${tag}:1`);
  }
  return ids;
}

function numberAttr(attrs: string, name: string): number {
  const match = new RegExp(`${name}="([\\d.]+)"`).exec(attrs);
  return match ? Number(match[1]) : 0;
}

/**
 * Lucide-Markup → `Path2D`-Liste.
 *
 * `Path2D` versteht nur `d`-Pfade; Rechtecke (Karosserie von Bus und Zug),
 * Räder und Linien werden hier nachgebaut. Ohne das fehlte beim Bus die
 * Karosserie und übrig blieben lose Striche (im Review aufgefallen).
 * Rein und DOM-frei, damit es in Tests läuft.
 */
export function iconPaths(markup: string): Path2D[] {
  const paths: Path2D[] = [];

  for (const match of markup.matchAll(/<path[^>]*d="([^"]+)"/g)) {
    paths.push(new Path2D(match[1]));
  }

  for (const match of markup.matchAll(/<circle([^>]*)\/?>/g)) {
    const attrs = match[1];
    const path = new Path2D();
    path.arc(numberAttr(attrs, "cx"), numberAttr(attrs, "cy"), numberAttr(attrs, "r"), 0, Math.PI * 2);
    paths.push(path);
  }

  for (const match of markup.matchAll(/<rect([^>]*)\/?>/g)) {
    const attrs = match[1];
    const path = new Path2D();
    const radius = numberAttr(attrs, "rx") || numberAttr(attrs, "ry");
    if (typeof path.roundRect === "function") {
      path.roundRect(
        numberAttr(attrs, "x"),
        numberAttr(attrs, "y"),
        numberAttr(attrs, "width"),
        numberAttr(attrs, "height"),
        radius,
      );
    } else {
      path.rect(
        numberAttr(attrs, "x"),
        numberAttr(attrs, "y"),
        numberAttr(attrs, "width"),
        numberAttr(attrs, "height"),
      );
    }
    paths.push(path);
  }

  for (const match of markup.matchAll(/<line([^>]*)\/?>/g)) {
    const attrs = match[1];
    const path = new Path2D();
    path.moveTo(numberAttr(attrs, "x1"), numberAttr(attrs, "y1"));
    path.lineTo(numberAttr(attrs, "x2"), numberAttr(attrs, "y2"));
    paths.push(path);
  }

  return paths;
}

function drawIcon(paths: Path2D[], color: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;

  const context = canvas.getContext("2d");
  if (!context) return "";

  context.scale(SIZE / VIEWBOX, SIZE / VIEWBOX);
  // Etwas Innenabstand, sonst klebt der Halo am Bildrand und wird beschnitten.
  context.translate(VIEWBOX * 0.05, VIEWBOX * 0.05);
  context.scale(0.9, 0.9);
  context.lineWidth = 2.2;
  context.lineCap = "round";
  context.lineJoin = "round";
  context.strokeStyle = color;

  // Halo in Weiß unter der Linie: hält das Symbol auf dunklen wie hellen
  // Basemaps lesbar.
  context.shadowColor = "rgba(255,255,255,0.95)";
  context.shadowBlur = 1.5;
  for (const path of paths) context.stroke(path);

  context.shadowBlur = 0;
  for (const path of paths) context.stroke(path);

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
        [VEHICLE_ICON_BUS, LUCIDE_ICONS.bus, color.bus],
        [VEHICLE_ICON_TRAIN, LUCIDE_ICONS["train-front"], color.train],
      ] as const
    ).map(async ([name, markup, tint]) => {
      if (map.hasImage(name)) return;
      const image = await loadImage(drawIcon(iconPaths(markup), tint));
      // Die Karte kann in der Zwischenzeit einen neuen Stil geladen haben.
      if (map.hasImage(name)) return;
      map.addImage(name, image, { pixelRatio: 1 });
    }),
  );
}

/**
 * Liniennummer am Marker als Badge in der Optik der App (`LineBadge`):
 * Radius `--radius-badge` (6 px), Höhe 18 px, 12 px fett, gleiche Farbe.
 *
 * Das Verkehrsmittel-Symbol steckt schon im Fahrzeugpunkt daneben — ein
 * zweites im Label wäre doppelt (gesehen 12.11.).
 *
 * Warum als Bild je Linie: MapLibre kann Text nicht flächig füllen. Gezeichnet
 * wird in doppelter Größe, angezeigt mit `icon-size: 0.5`, damit es auf Retina
 * scharf bleibt.
 */

/**
 * Maße aus `LineBadge` (volle Groesse, wie in Abfahrten und Verbindungen):
 * `h-6 min-w-[34px] text-[12px] font-extrabold px-1.5 rounded-[--radius-badge]`.
 * `px-1.5` bei 16-px-Wurzel = 6 px je Seite.
 */
const BADGE_HEIGHT = 24;
const BADGE_MIN_WIDTH = 34;
const BADGE_PADDING_X = 6;
const BADGE_RADIUS = 6;
const BADGE_FONT_SIZE = 12;
const BADGE_FONT_WEIGHT = 800;

/** Skalierung Bild → Karte. */
const LABEL_SCALE = 2;

export function lineLabelImage(line: string, color: string, textColor: string): string {
  const canvas = document.createElement("canvas");
  const s = LABEL_SCALE;

  /*
    Dieselbe Schrift wie `font-ui` im Rest der App (Archivo, ExtraBold) und
    dieselbe Ziffernbreite (`tabular`). Faellt Archivo aus, nimmt der Browser
    die Ersatzschrift — die Zahlenbreite haengt dann an dieser Messung, das
    Bild wird entsprechend breiter.
  */
  const font = `${BADGE_FONT_WEIGHT} ${BADGE_FONT_SIZE * s}px Archivo, "Helvetica Neue", Arial, sans-serif`;
  const probe = canvas.getContext("2d");
  // Erst die Schrift setzen, dann messen — sonst misst der Browser mit 10px.
  if (probe) probe.font = font;
  const textWidth = probe ? probe.measureText(line).width : line.length * 7 * s;
  const badgeWidth = Math.max(BADGE_MIN_WIDTH * s, Math.ceil(textWidth + 2 * BADGE_PADDING_X * s));

  const width = badgeWidth;
  const height = BADGE_HEIGHT * s;

  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return "";

  context.fillStyle = color;
  context.beginPath();
  if (typeof context.roundRect === "function") {
    context.roundRect(0, 0, badgeWidth, height, BADGE_RADIUS * s);
  } else {
    context.rect(0, 0, badgeWidth, height);
  }
  context.fill();

  context.font = font;
  context.fillStyle = textColor;
  context.textAlign = "center";
  context.textBaseline = "middle";
  /*
    `+0.5`: Browser setzen `text-baseline: middle` etwas zu hoch an. Ein halber
    Zeichnungspunkt ist auf der Karte ein Viertel Pixel — genug, damit die
    Ziffer mittig sitzt statt optisch zu tief.
  */
  context.fillText(line, badgeWidth / 2, height / 2 + 0.5 * s);

  return canvas.toDataURL("image/png");
}

/** Auf der Karte gezeigte Bildbreite geteilt durch die Zeichnung. */
export const LINE_LABEL_ICON_SIZE = 1 / LABEL_SCALE;

/** Bilder für alle Linien, die gerade auf der Karte stehen. */
export async function ensureLineLabels(
  map: ml.Map,
  lines: string[],
  color: string,
  textColor: string,
): Promise<void> {
  const unique = [...new Set(lines.filter(Boolean))];
  await Promise.all(
    unique.map(async (line) => {
      const name = `${LINE_LABEL_PREFIX}${line}`;
      if (map.hasImage(name)) return;
      const image = await loadImage(lineLabelImage(line, color, textColor));
      if (map.hasImage(name)) return;
      map.addImage(name, image, { pixelRatio: 1 });
    }),
  );
}

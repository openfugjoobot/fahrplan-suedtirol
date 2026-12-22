import { LIGHT, DARK } from "../palette.generated";
import { motKind } from "@/components/ui/mot";

/**
 * Haltestellen-Pins aus der EFA-API (`XML_COORD_REQUEST`).
 *
 * Warum hier ein eigener Abruf steht und nicht `/api/map-pins`: die Vorschau
 * laeuft als reiner Vite-Server ohne Next-Routen. Der Abruf bildet deshalb die
 * Parameter von `src/efa/endpoints/coordRequest.ts` nach — dieselben Werte,
 * dieselbe URL, nur ohne Next-Schicht dazwischen. Der Mapper (Ortsnamen aus
 * `STOP_NAME_WITH_PLACE`) ist hier bewusst NICHT dupliziert: die Vorschau
 * braucht fuer Cluster nur Position, Name und Gattung.
 *
 * Koordinaten kommen als `"lon,lat"` (WGS84) — geprueft an einer echten
 * Antwort, nicht angenommen.
 */

const EFA_BASE = "https://efa.sta.bz.it/app";

export interface Pin {
  id: string;
  name: string;
  lon: number;
  lat: number;
  mot: string;
}

/** Ein EFA-Attribut lesen (`attrs` ist eine Liste aus {name, value}). */
function attr(attrs: unknown, name: string): string {
  if (!Array.isArray(attrs)) return "";
  for (const entry of attrs) {
    const e = entry as { name?: unknown; value?: unknown };
    if (e?.name === name) return String(e.value ?? "").trim();
  }
  return "";
}

function parseCoords(raw: string): { lon: number; lat: number } | null {
  const [lonRaw, latRaw] = raw.split(",");
  const lon = Number(lonRaw);
  const lat = Number(latRaw);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return null;
  if (Math.abs(lon) > 180 || Math.abs(lat) > 90) return null;
  return { lon, lat };
}

/**
 * Haltestellen im Radius um einen Punkt.
 *
 * `language=de` und `coordOutputFormat=WGS84[DD.ddddd]` sind Pflicht: ohne das
 * Format antwortet EFA in einem anderen Bezugssystem, und die Punkte landen
 * Hunderte Meter daneben.
 */
export async function fetchPins(
  lat: number,
  lon: number,
  radius = 2000,
  signal?: AbortSignal,
): Promise<Pin[]> {
  const url = new URL(`${EFA_BASE}/XML_COORD_REQUEST`);
  const params: Record<string, string> = {
    language: "de",
    outputFormat: "JSON",
    coordOutputFormat: "WGS84[DD.ddddd]",
    locationServerActive: "1",
    useRealtime: "1",
    inclFilter: "1",
    coordListFormat: "JSON",
    coordListOutputFormat: "JSON",
    scale: "14",
    type_1: "stop",
    coord: `${lon}:${lat}:WGS84[DD.ddddd]`,
    radius_1: String(radius),
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`EFA ${response.status}`);

  /*
    EFA schickt `content-type: text/html` zu gueltigem JSON. Deshalb wird der
    Body direkt geparst statt auf den Header zu vertrauen.
  */
  const body = (await response.json()) as { pins?: unknown };
  const raw = Array.isArray(body?.pins) ? body.pins : [];

  const out: Pin[] = [];
  for (const item of raw) {
    const pin = item as Record<string, unknown>;
    const coords = parseCoords(String(pin.coords ?? ""));
    if (!coords) continue;
    out.push({
      id: String(pin.stateless ?? pin.id ?? ""),
      name: String(pin.desc ?? "").trim(),
      lon: coords.lon,
      lat: coords.lat,
      mot: attr(pin.attrs, "STOP_MOT_LIST"),
    });
  }
  return out;
}

/** Hex-Farbe je Gattung aus der generierten Palette (MapLibre kennt kein var()). */
/**
 * Farben der Pins als benannte Felder — nicht als `Record<string, string>`:
 * so weiss der Typ, dass es `train` & Co. gibt (die Palette ist `as const`).
 */
export interface PinColors {
  train: string;
  bus: string;
  cableway: string;
  replacement: string;
  walk: string;
}

export function pinColors(dark: boolean): PinColors {
  const l = (dark ? DARK : LIGHT).lines;
  return {
    train: l.train,
    bus: l.bus,
    cableway: l.cable,
    replacement: l.replacement,
    walk: l.walk,
  };
}

/** Gattung eines Pins — dieselbe Regel wie in der App, kein zweiter Satz Codes. */
export function pinKind(mot: string): keyof PinColors {
  return motKind(mot) as keyof PinColors;
}

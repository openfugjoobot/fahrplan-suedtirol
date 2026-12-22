/**
 * Liest `src/styles/tokens.css` als Rohtext und liefert die Token-Werte.
 *
 * Warum parsen statt abschreiben: das Blatt soll den Stand der Tokens zeigen,
 * nicht den Stand des Tages, an dem es geschrieben wurde. Neue Farbe im Repo →
 * `npm run design:sheet` → die Karte steht im PDF.
 *
 * `?raw` importiert die Datei als Text (Vite). Damit gibt es genau eine Quelle
 * für Werte, und zwar `tokens.css` selbst.
 */
import tokensCss from "../../../src/styles/tokens.css?raw";

export type TokenMap = Map<string, string>;

function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Inhalt des ersten Blocks für einen Selektor (unsere Token-Blöcke sind flach). */
function blockFor(css: string, selector: string): string {
  const start = css.indexOf(selector);
  if (start < 0) return "";
  const open = css.indexOf("{", start);
  if (open < 0) return "";
  const close = css.indexOf("}", open);
  if (close < 0) return "";
  return css.slice(open + 1, close);
}

function declarations(body: string): TokenMap {
  const map: TokenMap = new Map();
  for (const match of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];
    if (!name || !value) continue;
    map.set(name, value.trim().replace(/\s+/g, " "));
  }
  return map;
}

const css = stripComments(tokensCss);

export const light = declarations(blockFor(css, ":root"));
export const dark = declarations(blockFor(css, '[data-theme="dark"]'));

/** Ein Wert, der in beiden Themes gilt (nur im hellen Block definiert). */
export function value(name: string): string {
  return dark.get(name) ?? light.get(name) ?? "";
}

export function lightValue(name: string): string {
  return light.get(name) ?? "";
}

export function darkValue(name: string): string {
  return dark.get(name) ?? light.get(name) ?? "";
}

/* ------------------------------------------------------------------ Farbe */

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Nur Hex-Werte werden gerechnet; `rgba(…)` (Schatten, Scrim) bleiben Text. */
export function hexToRgb(hex: string): Rgb | null {
  const raw = hex.trim();
  const match = /^#([0-9a-f]{6})$/i.exec(raw) ?? /^#([0-9a-f]{3})$/i.exec(raw);
  if (!match) return null;
  const digits = match[1] ?? "";
  const full =
    digits.length === 3
      ? digits
          .split("")
          .map((char) => char + char)
          .join("")
      : digits;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function channel(value255: number): number {
  const c = value255 / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number | null {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

/** WCAG-2.x-Kontrastverhältnis, auf zwei Stellen. `null`, wenn kein Hex. */
export function contrast(foreground: string, background: string): number | null {
  const a = luminance(foreground);
  const b = luminance(background);
  if (a === null || b === null) return null;
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}

/** Lesbare Schrift auf einer Fläche: dunkel oder hell, je nach Helligkeit. */
export function readableOn(hex: string): string {
  const l = luminance(hex);
  if (l === null) return "var(--ink)";
  return l > 0.42 ? "#0E1214" : "#FFFFFF";
}

/* ------------------------------------------------------------ Token-Gruppen */

export interface ColorToken {
  name: string;
  light: string;
  dark: string;
  use: string;
}

export function colorToken(name: string, use: string): ColorToken {
  return { name, light: lightValue(name), dark: darkValue(name), use };
}

export const BASE_COLORS: ColorToken[] = [
  colorToken("--brand", "Brand: actions, active surface, map stops. The primary colour of the interface."),
  colorToken("--brand-strong", "Darker brand: hover on brand surfaces, links on brand-soft, text on brand-soft."),
  colorToken("--brand-soft", "Brand as a surface: hover, selected chips, brand icon on a quiet ground."),
  colorToken("--brand-light", "Sheet handle while dragging, brand for diagram lines."),
  colorToken("--brand-faded", "Weakened brand for illustrations (second mountain ridge, route motif)."),
  colorToken("--ink", "Text and icons at full emphasis."),
  colorToken("--ink-muted", "Secondary text: place, hints, labels, placeholder."),
  colorToken("--surface", "Card, sheet, field — everything that sits above the ground."),
  colorToken("--canvas", "Ground behind surfaces and fields; empty states."),
  colorToken("--line", "Dividers, borders, disabled tracks."),
  colorToken("--border-strong", "Stronger border where --line is too quiet (divider between two surfaces)."),
  colorToken("--chrome-color", "Browser and system bar (theme-color), identical in both themes."),
  colorToken("--scrim", "Dimming under dialogs. Lighter in light mode, deeper in dark."),
];

export const STATUS_COLORS: ColorToken[] = [
  colorToken("--delay", "Delay: text, badge number, warning triangle. Never a surface with text on it."),
  colorToken("--delay-soft", "Surface behind a delay (badge, error circle in StatePanel)."),
  colorToken("--on-delay", "Text on the delay badge (--delay). White in light, near-black in dark."),
  colorToken("--cancel", "Cancellation and error: chip, status dot, invalid field."),
  colorToken("--on-cancel", "Text on the cancellation chip."),
  colorToken("--ok", "On time, “now”, fence active: confirmed presence."),
  colorToken("--map-geofence", "Companion fence on the map."),
  colorToken("--map-geofence-active", "Fence once you are inside it."),
];

export const LINE_COLORS: ColorToken[] = [
  colorToken("--line-train", "Train. Badge, map line, detail. Deliberately violet in the dark, otherwise it equals the bus."),
  colorToken("--line-bus", "Bus, including regional bus (motType 6). House blue."),
  colorToken("--line-cable", "Cable car and rack railway (code 8/11/12)."),
  colorToken("--line-replacement", "Replacement bus (EFA line code 17). Own colour, because it is not a normal bus."),
  colorToken("--line-walk", "Footpath: neutral grey, no mode."),
  colorToken("--line-tram", "Tram. Reserved: there is no MotKind for it yet."),
  colorToken("--on-line", "Text on every line surface. White in light, dark in dark — the line colours flip with it."),
];

export const MAP_COLORS: ColorToken[] = [
  colorToken("--map-land", "Land of the basemap."),
  colorToken("--map-vegetation", "Forest and green space."),
  colorToken("--map-vegetation-soft", "Second green step (meadow, open scrub)."),
  colorToken("--map-urban", "Built-up area."),
  colorToken("--map-water", "Water."),
  colorToken("--map-road", "Road."),
  colorToken("--map-road-major", "Major road."),
  colorToken("--map-road-casing", "Road edge: separates road from ground."),
  colorToken("--map-label", "Map label (places)."),
  colorToken("--map-label-muted", "Minor roads, small places, field names."),
  colorToken("--map-label-halo", "Halo around a label so it reads on any ground."),
  colorToken("--map-boundary", "Municipal and regional boundary."),
  colorToken("--map-waterway-label", "River and stream names."),
  colorToken("--map-stop", "Active stop on the map."),
  colorToken("--map-stop-muted", "Inactive stop (additionally reduced in opacity)."),
  colorToken("--map-line-outline", "Route line outline. Light in BOTH themes."),
  colorToken("--map-pin-stroke", "Border of the stop dots."),
  colorToken("--map-pin-surface", "Surface of start and end."),
];

/** Paare, deren Verhältnis das Blatt nachrechnet. */
export interface ContrastPair {
  label: string;
  fg: string;
  bg: string;
  /** Mindestanforderung: 4.5 Text, 3.0 große Schrift / Bedienelement. */
  min: number;
  note?: string;
}

export const CONTRAST_PAIRS: ContrastPair[] = [
  { label: "ink on surface", fg: "--ink", bg: "--surface", min: 4.5 },
  { label: "ink on canvas", fg: "--ink", bg: "--canvas", min: 4.5 },
  { label: "ink-muted on surface", fg: "--ink-muted", bg: "--surface", min: 4.5 },
  { label: "brand on surface", fg: "--brand", bg: "--surface", min: 4.5, note: "link colour" },
  { label: "brand on canvas", fg: "--brand", bg: "--canvas", min: 4.5, note: "on #F7F9FA instead of #F4F6F7" },
  { label: "brand-strong on brand-soft", fg: "--brand-strong", bg: "--brand-soft", min: 4.5, note: "active language chip" },
  { label: "on-line on line-bus", fg: "--on-line", bg: "--line-bus", min: 4.5, note: "badge, 12 px" },
  { label: "on-line on line-train", fg: "--on-line", bg: "--line-train", min: 4.5, note: "badge, 12 px" },
  { label: "on-line on line-cable", fg: "--on-line", bg: "--line-cable", min: 4.5 },
  { label: "on-line on line-replacement", fg: "--on-line", bg: "--line-replacement", min: 4.5 },
  { label: "on-line on line-walk", fg: "--on-line", bg: "--line-walk", min: 4.5 },
  { label: "delay on surface", fg: "--delay", bg: "--surface", min: 4.5 },
  { label: "ok on surface", fg: "--ok", bg: "--surface", min: 4.5 },
  { label: "cancel on surface", fg: "--cancel", bg: "--surface", min: 4.5 },
  { label: "on-delay on delay", fg: "--on-delay", bg: "--delay", min: 4.5, note: "counter badge" },
  { label: "on-cancel on cancel", fg: "--on-cancel", bg: "--cancel", min: 4.5, note: "cancelled chip" },
  { label: "map-label on map-land", fg: "--map-label", bg: "--map-land", min: 4.5, note: "map, not app" },
  { label: "map-stop on map-land", fg: "--map-stop", bg: "--map-land", min: 3, note: "dot, no text" },
];

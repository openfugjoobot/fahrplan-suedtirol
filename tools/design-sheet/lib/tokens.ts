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
  colorToken("--brand", "Marke: Aktionen, aktive Fläche, Karten-Stops. Primärfarbe der Oberfläche."),
  colorToken("--brand-strong", "Marke dunkler: Hover von Markenflächen, Links auf Markenfläche, Schrift auf --brand-soft."),
  colorToken("--brand-soft", "Marke als Fläche: Hover, ausgewählte Chips, Marken-Icon auf ruhigem Grund."),
  colorToken("--brand-light", "Ziehen am Blattgriff, Marke für Linien im Diagramm."),
  colorToken("--brand-faded", "Abgeschwächte Marke für Illustrationen (zweite Bergkette, Streckenmotiv)."),
  colorToken("--ink", "Text und Symbole mit voller Betonung."),
  colorToken("--ink-muted", "Zweitrangiger Text: Ort, Hinweise, Labels, Platzhalter."),
  colorToken("--surface", "Karte, Blatt, Feld: alles, was über dem Grund liegt."),
  colorToken("--canvas", "Grund hinter Flächen und Feldern; leere Zustände."),
  colorToken("--line", "Trennlinien, Rahmen, deaktivierte Spuren."),
  colorToken("--border-strong", "Kräftiger Rahmen, wo --line zu leise ist (Trennlinie zweier Flächen)."),
  colorToken("--chrome-color", "Browser- und Systemleiste (theme-color), in beiden Themes gleich."),
  colorToken("--scrim", "Abdunklung unter Dialogen. Hell schwächer, dunkel tiefer."),
];

export const STATUS_COLORS: ColorToken[] = [
  colorToken("--delay", "Verspätung: Text, Badge-Zahl, Warndreieck. Nie als Fläche mit Text darauf."),
  colorToken("--delay-soft", "Fläche hinter der Verspätung (Badge, Fehlerkreis im StatePanel)."),
  colorToken("--on-delay", "Schrift auf dem Verzögerungs-Badge (--delay). Hell weiß, dunkel fast schwarz."),
  colorToken("--cancel", "Ausfall und Fehler: Chip, Statuspunkt, ungültiges Feld."),
  colorToken("--on-cancel", "Schrift auf dem Ausfall-Chip."),
  colorToken("--ok", "Pünktlich, „jetzt“, Geofence aktiv: bestätigte Gegenwart."),
  colorToken("--map-geofence", "Fangradius des Fahrtbegleiters auf der Karte."),
  colorToken("--map-geofence-active", "Fangradius, sobald man drin steht."),
];

export const LINE_COLORS: ColorToken[] = [
  colorToken("--line-train", "Zug. Badge, Kartenlinie, Detail. Dunkel bewusst ins Violette, sonst gleich mit dem Bus."),
  colorToken("--line-bus", "Bus (auch Regionalbus, Code 6). Haus-Blau."),
  colorToken("--line-cable", "Seil- und Zahnradbahn (Code 8/11/12)."),
  colorToken("--line-replacement", "Ersatzbus (EFA-Liniencode 17). Eigene Farbe, weil er kein normaler Bus ist."),
  colorToken("--line-walk", "Fußweg: neutrales Grau, keine Gattung."),
  colorToken("--line-tram", "Straßenbahn. Reserviert: es gibt noch keinen MotKind dafür."),
  colorToken("--on-line", "Schrift auf jeder Linienfläche. Hell weiß, dunkel dunkel – die Linienfarben drehen mit."),
];

export const MAP_COLORS: ColorToken[] = [
  colorToken("--map-land", "Landfläche der Basemap."),
  colorToken("--map-vegetation", "Wald und Grünfläche."),
  colorToken("--map-vegetation-soft", "Zweite Grünstufe (Weide, lockerer Bewuchs)."),
  colorToken("--map-urban", "Siedlungsfläche."),
  colorToken("--map-water", "Wasser."),
  colorToken("--map-road", "Straße."),
  colorToken("--map-road-major", "Hauptstraße."),
  colorToken("--map-road-casing", "Straßenrand: trennt Straße von Fläche."),
  colorToken("--map-label", "Kartenbeschriftung (Orte)."),
  colorToken("--map-label-muted", "Nebenstraße, kleine Orte, Flurnamen."),
  colorToken("--map-label-halo", "Hof um die Beschriftung, damit sie auf jeder Fläche liest."),
  colorToken("--map-boundary", "Gemeinde- und Regionsgrenze."),
  colorToken("--map-waterway-label", "Fluss- und Bachnamen."),
  colorToken("--map-stop", "Aktive Haltestelle auf der Karte."),
  colorToken("--map-stop-muted", "Inaktive Haltestelle (zusätzlich über Deckkraft zurückgenommen)."),
  colorToken("--map-line-outline", "Umrandung der Routenlinie. In BEIDEN Themes hell."),
  colorToken("--map-pin-stroke", "Rand der Haltestellen-Punkte."),
  colorToken("--map-pin-surface", "Fläche von Start und Ziel."),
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
  { label: "ink auf surface", fg: "--ink", bg: "--surface", min: 4.5 },
  { label: "ink auf canvas", fg: "--ink", bg: "--canvas", min: 4.5 },
  { label: "ink-muted auf surface", fg: "--ink-muted", bg: "--surface", min: 4.5 },
  { label: "brand auf surface", fg: "--brand", bg: "--surface", min: 4.5, note: "Linkfarbe" },
  { label: "brand auf canvas", fg: "--brand", bg: "--canvas", min: 4.5, note: "auf #F7F9FA statt #F4F6F7" },
  { label: "brand-strong auf brand-soft", fg: "--brand-strong", bg: "--brand-soft", min: 4.5, note: "aktiver Sprach-Chip" },
  { label: "on-line auf line-bus", fg: "--on-line", bg: "--line-bus", min: 4.5, note: "Badge 12 px" },
  { label: "on-line auf line-train", fg: "--on-line", bg: "--line-train", min: 4.5, note: "Badge 12 px" },
  { label: "on-line auf line-cable", fg: "--on-line", bg: "--line-cable", min: 4.5 },
  { label: "on-line auf line-replacement", fg: "--on-line", bg: "--line-replacement", min: 4.5 },
  { label: "on-line auf line-walk", fg: "--on-line", bg: "--line-walk", min: 4.5 },
  { label: "delay auf surface", fg: "--delay", bg: "--surface", min: 4.5 },
  { label: "ok auf surface", fg: "--ok", bg: "--surface", min: 4.5 },
  { label: "cancel auf surface", fg: "--cancel", bg: "--surface", min: 4.5 },
  { label: "on-delay auf delay", fg: "--on-delay", bg: "--delay", min: 4.5, note: "Zähler-Badge" },
  { label: "on-cancel auf cancel", fg: "--on-cancel", bg: "--cancel", min: 4.5, note: "Ausfall-Chip" },
  { label: "map-label auf map-land", fg: "--map-label", bg: "--map-land", min: 4.5, note: "Karte, nicht App" },
  { label: "map-stop auf map-land", fg: "--map-stop", bg: "--map-land", min: 3, note: "Punkt, kein Text" },
];

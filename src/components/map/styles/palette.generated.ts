/**
 * GENERIERT — nicht bearbeiten.
 *
 * Quelle: src/styles/tokens.css (Tokens --map-*)
 * Erzeugt von: scripts/gen-map-palette.mjs
 *
 * MapLibre malt in WebGL und versteht keine CSS-Variablen; die Werte muessen
 * als Hex vorliegen. Dieser Umweg haelt tokens.css als einzige Farbquelle.
 */
export const LIGHT = {
  "land": "#F7F8F8",
  "vegetation": "#E4EBE2",
  "vegetationSoft": "#DCE7DC",
  "urban": "#F7F8F8",
  "water": "#D4E3EA",
  "road": "#FFFFFF",
  "roadMajor": "#F8F9FA",
  "roadCasing": "#E3E8EA",
  "label": "#0F1C22",
  "labelMuted": "#5B6B73",
  "labelHalo": "#FFFFFF",
  "boundary": "#D5D8DA",
  "waterwayLabel": "#7FA8BC",
  "stop": "#0D7AAC",
  "stopMuted": "#9BA9B1",
  "geofence": "#0D7AAC",
  "geofenceActive": "#1D7A4C",
  "lineOutline": "#FFFFFF",
  "pinStroke": "#FFFFFF",
  "pinSurface": "#FFFFFF",
  "lines": {
    "train": "#14225C",
    "bus": "#0D7AAC",
    "cable": "#C2410C",
    "replacement": "#9A4A00",
    "walk": "#5B6B73"
  }
} as const;

export const DARK = {
  "land": "#161B1E",
  "vegetation": "#1D2721",
  "vegetationSoft": "#22322B",
  "urban": "#161B1E",
  "water": "#22323A",
  "road": "#2B3338",
  "roadMajor": "#333C42",
  "roadCasing": "#0E1214",
  "label": "#E9EFF2",
  "labelMuted": "#9BA9B1",
  "labelHalo": "#0E1214",
  "boundary": "#2B3338",
  "waterwayLabel": "#5B7A88",
  "stop": "#58B4E0",
  "stopMuted": "#6F7D85",
  "geofence": "#58AEDA",
  "geofenceActive": "#5FC58F",
  "lineOutline": "#FFFFFF",
  "pinStroke": "#FFFFFF",
  "pinSurface": "#FFFFFF",
  "lines": {
    "train": "#8E6EE8",
    "bus": "#58AEDA",
    "cable": "#F58B4C",
    "replacement": "#F3B04A",
    "walk": "#9BA9B1"
  }
} as const;

export type MapPalette = typeof LIGHT;

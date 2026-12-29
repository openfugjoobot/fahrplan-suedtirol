/**
 * Kartenkonstanten und die Anpassung der Protomaps-Themes an unsere Tokens.
 * Farben stehen NICHT hier: sie kommen aus `palette.generated.ts`, das
 * `scripts/gen-map-palette.mjs` aus `src/styles/tokens.css` erzeugt. MapLibre
 * malt in WebGL und kennt keine CSS-Variablen, deshalb der Umweg über eine
 * generierte Datei statt `var(--x)` direkt im Style.
 */
import { DARK, LIGHT } from "./palette.generated";

export type StyleId = "standard" | "satellite" | "contrast";

/**
 * Protomaps-Schema v4 kennt diese Vektorquellen:
 * earth, water, landuse, natural, roads, boundaries, places, pois, buildings.
 */
export const SOURCE_ID = "protomaps";

/**
 * Eigene Vektorkacheln statt `api.protomaps.com`.
 *
 * Die Datei liegt same-origin unter `public/tiles/alps.pmtiles`. Sie kommt
 * nicht aus dem Repo, sondern beim Build aus dem Release-Asset
 * (`scripts/fetch-tiles.mjs`); geschnitten wird sie mit `scripts/build-tiles.sh`.
 * Der Stil braucht deshalb keinen API-Key mehr: keine Fremddomain in der CSP,
 * keine Key-Pflege in `.env.local`, kein Fremdzugriff pro Kartenaufruf.
 *
 * Copyright der Daten bleibt: © OpenStreetMap-Mitwirkende (ODbL), siehe
 * `PROTOMAPS_ATTRIBUTION` in `build.ts`.
 */
export const TILES_PATH = "/tiles/alps.pmtiles";

/**
 * Tiefster Zoom im Archiv. Muss exakt dem `maxzoom` des Schnitts entsprechen
 * (siehe `scripts/build-tiles.sh`): ist der Wert größer, fragt MapLibre
 * Kacheln ab, die es nicht gibt, und die Karte bleibt ab dieser Stufe leer.
 * Darüber hinaus skaliert MapLibre die Vektorkacheln selbst hoch (Overzoom) —
 * die App zoomt bis 17, der Routenflug endet bei 13.
 */
export const PROTOMAPS_MAX_ZOOM = 14;

/**
 * URL der Kachelquelle für den Stil.
 *
 * Absolut, nicht relativ: der `pmtiles://`-Handler bekommt die URL unverändert
 * von MapLibre und löst sie nicht gegen den Seitenursprung auf. Ohne
 * `window` (Tests, Server) bleibt der Pfad allein — dort wird die URL nur
 * geprüft, nicht abgerufen.
 */
export function tilesUrl(): string {
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return `pmtiles://${origin}${TILES_PATH}`;
}

/** Glyphen für Ortsnamen. Noto Sans, wie im Design-System. */
/*
  Fonts: protomaps.github.io/basemaps-assets — dasselbe Repo wie Sprite und
  Stile, also eine Quelle für alle Karten-Assets.

  Vorher `fonts.openmaptiles.org`: Der Host liefert seit (mindestens) 07.12.
  für JEDEN Bereich `200 text/html` mit einer Marketing-Seite (2,7 KB,
  geprüft per curl, auch für 0-255). MapLibre meldete pro Codepunkt
  „Unable to load glyph range … rendering locally“ — 64 bis 75 Warnungen pro
  Seitenaufruf, und alle Kartenbeschriftungen standen in Ersatzschrift statt
  in Noto Sans. `api.protomaps.com/fonts` antwortet weiterhin 404/403, der
  Assets-Host liefert dagegen echte PBFs (0-255: 76 KB, 8192-8447: 64 KB).
*/
export const GLYPHS_URL =
  "https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf";

/**
 * Sprite-Bilder der Basemap-Vorlage (Icons für Sehenswürdigkeiten, Gipfel
 * usw.). Ohne Sprite laesst MapLibre die betreffenden Symbol-Layer still
 * fallen — die Karte bliebe dann an einzelnen Stellen leer.
 */
export const SPRITE_URL = "https://protomaps.github.io/basemaps-assets/sprites/v4/grayscale";

/**
 * Satellit hat keinen eigenen Vektoruntergrund — PMTiles liefert keine
 * Luftbilder. Esri-Raster plus die Label-Ebene der Basemap.
 */
export const SATELLITE_IMAGERY_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
export const SATELLITE_ATTRIBUTION =
  "&copy; Esri, Maxar, Earthstar Geographics | Protomaps &copy; OpenStreetMap";

/**
 * Farbüberlagerung auf ein Theme von `protomaps-themes-base`.
 * Warum nur diese Felder: die Vorlage bringt 80+ Farben mit. Alles zu
 * ersetzen hiesse, die Vorlage zu ersetzen — dann gehen die Kontraste
 * zwischen Strassen, Rand und Beschriftung verloren. Angepasst werden
 * gezielt die Flaechen und Texte, die den Charakter bestimmen.
 * Wo ein Token fehlt (Schummerung, Wasser-Beschriftung), steht der Wert
 * bewusst hier — als einzige Ausnahme, dokumentiert an der Stelle.
 */
export interface TokenOverrides {
  background: string;
  earth: string;
  water: string;
  park_a: string;
  park_b: string;
  wood_a: string;
  wood_b: string;
  scrub_a: string;
  scrub_b: string;
  landcover: {
    barren: string;
    farmland: string;
    forest: string;
    glacier: string;
    grassland: string;
    scrub: string;
    urban_area: string;
  };
  other: string;
  minor_a: string;
  minor_b: string;
  major: string;
  highway: string;
  /*
    Sonderflaechen (Krankenhaus, Industrie, Schule, Fussgaengerzone, Steg,
    Strand, Zoo, Flugfeld, Rollbahn). Die Vorlage malt sie in zwoelf
    verschiedenen Grautoenen — auf der Karte waren das die grauen Bloecke,
    die neben den Strassen wie Schmutz wirkten. Alle bekommen denselben
    Untergrundton: die App braucht keine Nutzungsart, sondern eine ruhige
    Flaeche fuer ihre Linien.
  */
  hospital: string;
  industrial: string;
  school: string;
  pedestrian: string;
  pier: string;
  beach: string;
  zoo: string;
  aerodrome: string;
  runway: string;
  minor_casing: string;
  major_casing_early: string;
  highway_casing_early: string;
  buildings: string;
  boundaries: string;
  city_label: string;
  city_label_halo: string;
  subplace_label: string;
  subplace_label_halo: string;
  state_label: string;
  state_label_halo: string;
  roads_label_major: string;
  roads_label_major_halo: string;
  roads_label_minor: string;
  roads_label_minor_halo: string;
  address_label: string;
  address_label_halo: string;
  waterway_label: string;
}

/** Überlagerung für den hellen Stil (Standard und Topografisch). */
export const LIGHT_OVERRIDES: TokenOverrides = {
  background: LIGHT.land,
  earth: LIGHT.land,
  water: LIGHT.water,
  // Gruen entsaettigt: die Karte ist Kulisse, die Linienfarben der App
  // (Zug-Violett, Bus-Azure) sollen darauf die staerksten Farben sein.
  park_a: LIGHT.vegetationSoft,
  park_b: LIGHT.vegetation,
  wood_a: LIGHT.vegetation,
  wood_b: LIGHT.vegetationSoft,
  scrub_a: LIGHT.vegetation,
  scrub_b: LIGHT.vegetationSoft,
  landcover: {
    barren: LIGHT.land,
    farmland: LIGHT.vegetationSoft,
    forest: LIGHT.vegetation,
    glacier: LIGHT.land,
    grassland: LIGHT.vegetationSoft,
    scrub: LIGHT.vegetation,
    urban_area: LIGHT.urban,
  },
  other: LIGHT.road,
  minor_a: LIGHT.road,
  minor_b: LIGHT.road,
  major: LIGHT.road,
  highway: LIGHT.roadMajor,
  hospital: LIGHT.land,
  industrial: LIGHT.land,
  school: LIGHT.land,
  pedestrian: LIGHT.land,
  pier: LIGHT.land,
  beach: LIGHT.land,
  zoo: LIGHT.land,
  aerodrome: LIGHT.land,
  runway: LIGHT.land,
  minor_casing: LIGHT.roadCasing,
  major_casing_early: LIGHT.roadCasing,
  highway_casing_early: LIGHT.roadCasing,
  buildings: LIGHT.urban,
  boundaries: LIGHT.boundary,
  city_label: LIGHT.label,
  city_label_halo: LIGHT.labelHalo,
  subplace_label: LIGHT.labelMuted,
  subplace_label_halo: LIGHT.labelHalo,
  state_label: LIGHT.labelMuted,
  state_label_halo: LIGHT.labelHalo,
  roads_label_major: LIGHT.labelMuted,
  roads_label_major_halo: LIGHT.labelHalo,
  roads_label_minor: LIGHT.labelMuted,
  roads_label_minor_halo: LIGHT.labelHalo,
  address_label: LIGHT.labelMuted,
  address_label_halo: LIGHT.labelHalo,
  // Flussnamen sind bewusst blasser als Ortsnamen, sonst konkurrieren sie
  // mit den Haltestellen.
  waterway_label: LIGHT.waterwayLabel,
};

/** Überlagerung für den dunklen Stil (Kontrast). */
export const DARK_OVERRIDES: TokenOverrides = {
  background: DARK.land,
  earth: DARK.land,
  water: DARK.water,
  park_a: DARK.vegetation,
  park_b: DARK.vegetationSoft,
  wood_a: DARK.vegetation,
  wood_b: DARK.vegetationSoft,
  scrub_a: DARK.vegetation,
  scrub_b: DARK.vegetationSoft,
  landcover: {
    barren: DARK.urban,
    farmland: DARK.vegetation,
    forest: DARK.vegetation,
    glacier: DARK.urban,
    grassland: DARK.vegetationSoft,
    scrub: DARK.vegetation,
    urban_area: DARK.urban,
  },
  other: DARK.road,
  minor_a: DARK.road,
  minor_b: DARK.road,
  major: DARK.road,
  highway: DARK.roadMajor,
  hospital: DARK.land,
  industrial: DARK.land,
  school: DARK.land,
  pedestrian: DARK.land,
  pier: DARK.land,
  beach: DARK.land,
  zoo: DARK.land,
  aerodrome: DARK.land,
  runway: DARK.land,
  minor_casing: DARK.roadCasing,
  major_casing_early: DARK.roadCasing,
  highway_casing_early: DARK.roadCasing,
  buildings: DARK.urban,
  boundaries: DARK.boundary,
  city_label: DARK.label,
  city_label_halo: DARK.labelHalo,
  subplace_label: DARK.labelMuted,
  subplace_label_halo: DARK.labelHalo,
  state_label: DARK.labelMuted,
  state_label_halo: DARK.labelHalo,
  roads_label_major: DARK.labelMuted,
  roads_label_major_halo: DARK.labelHalo,
  roads_label_minor: DARK.labelMuted,
  roads_label_minor_halo: DARK.labelHalo,
  address_label: DARK.labelMuted,
  address_label_halo: DARK.labelHalo,
  // Kein Token — siehe heller Stil.
  waterway_label: DARK.waterwayLabel,
};

export const OVERRIDES: Record<Exclude<StyleId, "satellite">, TokenOverrides> = {
  standard: LIGHT_OVERRIDES,
  contrast: DARK_OVERRIDES,
};

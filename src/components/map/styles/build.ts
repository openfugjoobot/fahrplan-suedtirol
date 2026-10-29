import type { StyleSpecification } from "maplibre-gl";
import {
  layers as basemapLayers,
  namedTheme,
  type Theme,
} from "protomaps-themes-base";

import {
  GLYPHS_URL,
  OVERRIDES,
  PROTOMAPS_MAX_ZOOM,
  PROTOMAPS_TILES_URL,
  SATELLITE_ATTRIBUTION,
  SATELLITE_IMAGERY_URL,
  SOURCE_ID,
  SPRITE_URL,
  type StyleId,
} from "./theme";

/**
 * Die vier Kartenstile — gebaut auf dem offiziellen Protomaps-Basemap.
 *
 * Grundlage ist `protomaps-themes-base` mit der vollstaendigen Layer-Vorlage
 * (68 Layer inkl. Sprite und Labels). Wir setzen nur die Palette und die
 * Projekt-Eigenheiten obendrauf — keine eigenen Layer, keine Layer-Loeschung
 * mehr. Was auf der Karte fehlen soll, wird ueber die Palette unsichtbar
 * gemacht (gleiche Farbe wie der Untergrund), nicht per Filter.
 */

const PROTOMAPS_ATTRIBUTION =
  'Protomaps &copy; <a href="https://openstreetmap.org">OpenStreetMap</a>';

/**
 * Zuordnung unserer `Layer`-Namen zu den Basemap-Themes.
 *
 * `light` ist laut Protomaps-Doku die allgemeine Basemap ("general-purpose
 * basemap with icons") und bringt Wasser, Gruen und Strassen in einer ruhigen
 * Abstufung mit. `grayscale` ist für Datenvisualisierung gedacht und hat keine
 * POIs — seit der Umstellung auf `light` muessen die POI-Layer selbst stumm
 * gestellt werden (siehe HIDE_POIS unten).
 */
const THEME_FOR: Record<Exclude<StyleId, "satellite">, string> = {
  standard: "light",
  contrast: "dark",
};

function themeFor(id: Exclude<StyleId, "satellite">): Theme {
  /*
    Vorlage kopieren und unsere Token-Farben darueberlegen. Die Vorlage deckt
    alle ~80 Felder ab; wir ersetzen nur die, die den Charakter bestimmen
    (siehe TokenOverrides in theme.ts). Alles andere bleibt gepflegte Vorlage.
  */
  const base = namedTheme(THEME_FOR[id]);
  return { ...base, ...OVERRIDES[id] } as Theme;
}

/**
 * Kachelquelle mit eingebautem API-Key.
 *
 * Der Key MUSS in der URL stehen — ohne ihn antwortet api.protomaps.com mit
 * ``ERR_FAILED`` und die Karte bleibt leer, was im Browser nur als
 * fehlgeschlagener Request auffaellt (kein Hinweis auf den fehlenden Key).
 *
 * Zwei Wege, beide noetig:
 *   - Next.js:  `process.env.NEXT_PUBLIC_PROTOMAPS_API_KEY` wird beim Build
 *               statisch ersetzt.
 *   - Vite-Vorschau: dort gibt es kein `process`. Der Zugriff lief hier in
 *               "process is not defined" und die Vorschau blieb bei "lade …"
 *               stehen — deshalb `typeof process` pruefen und sonst
 *               `import.meta.env` lesen.
 *
 * Ein Karten-Key ist kein Geheimnis wie ein Server-Token: er liegt ohnehin in
 * jeder Kachel-URL, die der Browser anfordert.
 */
function tilesUrl(): string {
  const fromProcess =
    typeof process !== "undefined" && process.env
      ? (process.env.NEXT_PUBLIC_PROTOMAPS_API_KEY ?? process.env.NEXT_PUBLIC_PROTOMAPS_KEY)
      : undefined;
  const fromVite =
    fromProcess ??
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_PROTOMAPS_API_KEY;
  const key = fromVite ?? "";
  if (!key) return PROTOMAPS_TILES_URL;
  return `${PROTOMAPS_TILES_URL}${PROTOMAPS_TILES_URL.includes("?") ? "&" : "?"}key=${key}`;
}

function vectorSource() {
  return {
    type: "vector" as const,
    tiles: [tilesUrl()],
    maxzoom: PROTOMAPS_MAX_ZOOM,
    attribution: PROTOMAPS_ATTRIBUTION,
  };
}

interface BuildOptions {
  /** Name im Style (Debug/Devtools). */
  name: Exclude<StyleId, "satellite">;
  /**
   * Sprache der Kartenbeschriftung (`de`, `it`, `en`).
   *
   * Protomaps liefert Uebersetzungen als `name:de`, `name:it`, `name:en` mit;
   * die Vorlage waehlt daraus. Die Regel ist nicht "nimm die Zielsprache",
   * sondern (laut Doku): lokale Namen nur zeigen, wenn sie in einer anderen
   * Schrift stehen, sonst Zielsprache. Deshalb bleibt bei Bozen die lokale
   * Doppelform "Bolzano - Bozen" — sie ist lateinisch wie Deutsch.
   */
  lang?: MapLang;
}

/** Sprachen, die die Karte kennt — deckungsgleich mit den App-Locales. */
export type MapLang = "de" | "it" | "en";

/**
 * Ab welchem `population_rank` ein Ort gezeichnet wird.
 *
 * `min_zoom` ist in MapLibre eine RESERVIERTE Eigenschaft (Kachel-Aufloesung).
 * Gemessen: Features tragen `min_zoom` als Zahl (Flaas 11, Weiler 13), aber
 * `["get", "min_zoom"]` in einem Ausdruck greift nicht — 6 passende Gemeinden
 * bei z13.5 ergaben 0 gezeichnete Labels. `population_rank` verhaelt sich
 * dagegen normal und ist der Rang, den die Vorlage selbst fuer Schriftgroessen
 * nutzt.
 *
 * Grenze 4: Weiler und Hofnamen haben Rang 1-3, Gemeinden ab 4
 * (gemessen: Flaas 4, Mölten 4, Klausen 4, Leifers 6, Brixen 7, Bozen 8).
 */
const MIN_PLACE_RANK = 4;

/**
 * Schaltet POIs sowie Stadtteile stumm und blendet Weiler-Ortsnamen aus.
 * Gilt fuer JEDEN Kartenstil — eine gemeinsame Funktion statt drei Kopien.
 */
function applyProjectFilters(
  layers: StyleSpecification["layers"],
): StyleSpecification["layers"] {
  return layers.map((l) => {
    if (l.type !== "symbol") return l;
    const layout = ("layout" in l ? l.layout : undefined) as Record<string, unknown> | undefined;

    /*
      POIs und Stadtteile: Icon und Text leer.

      `light`/`dark` bringen Haltestellensymbole und Sehenswuerdigkeiten mit.
      Die Haltestellen kommen bei uns aus der EFA-API und liegen nach
      OSM-Geometrie versetzt; doppelt waeren sie schlimmer als gar nicht.
    */
    if (l.id === "pois" || l.id === "places_subplace") {
      return {
        ...l,
        layout: { ...(layout ?? {}), "icon-image": "", "text-field": "" },
      } as StyleSpecification["layers"][number];
    }

    /*
      Ortsnamen: Schriftgroesse 0 fuer alles, was Protomaps erst ab z12
      zeigt (Weiler und Hofnamen). Die Vorlage skaliert ohnehin nach Zoom;
      der Faktor hier kommt obendrauf und wirkt nur als Ein/Aus.
    */
    if (l.id === "places_locality") {
      /*
        Weiler ausblenden ueber `text-field`, NICHT ueber `text-size`.
        Grund (alles gemessen, nicht geraten):

        - Zahlenvergleiche in einem Layer-`filter` greifen auf dieser Quelle
          nicht: `[">=", ["get", "population_rank"], 0]` liefert 0 Features,
          obwohl der Wert als Zahl am Feature steht. Nur `["has", …]` und
          `["==", "kind", …]` funktionieren.
        - `text-size` mit `case` innen ist unzulaessig (zoom-Ausdruck darf nur
          unter `step`/`interpolate` stehen) und brachte bei z13.5 sogar mehr
          Weiler als vorher.

        `text-field` darf dagegen frei mit `case` arbeiten. Der `case` gibt
        Weilern (`min_zoom >= 12`) einen leeren String — MapLibre platziert
        dann kein Symbol. Fuer alles andere bleibt der gepflegte Ausdruck der
        Vorlage stehen (Sprachwahl, Schrift, Doppelnamen).
      */
      const field = layout?.["text-field"];
      return {
        ...l,
        layout: {
          ...(layout ?? {}),
          "text-field": [
            "case",
            [">=", ["to-number", ["get", "population_rank"]], MIN_PLACE_RANK],
            field ?? ["get", "name"],
            "",
          ],
        },
      } as unknown as StyleSpecification["layers"][number];
    }

    return l;
  });
}

/** Ein Vektor-Style auf Basis der offiziellen Basemap-Layer. */
export function vectorStyle({ name, lang = "de" }: BuildOptions): StyleSpecification {
  const sources: StyleSpecification["sources"] = { [SOURCE_ID]: vectorSource() };

  const layers = basemapLayers(SOURCE_ID, themeFor(name), {
    lang,
  }) as StyleSpecification["layers"];

  return {
    version: 8,
    name,
    glyphs: GLYPHS_URL,
    sprite: SPRITE_URL,
    sources,
    layers: applyProjectFilters(layers),
  };}

/**
 * Satellit: Esri-Luftbild als Raster, darueber nur die Ortsnamen der
 * offiziellen Basemap. PMTiles liefert keine Luftbilder — ohne Rasterquelle
 * gaebe es keinen vierten Stil.
 */
export function satelliteStyle(lang: MapLang = "de"): StyleSpecification {
  return {
    version: 8,
    name: "satellite",
    glyphs: GLYPHS_URL,
    sprite: SPRITE_URL,
    sources: {
      imagery: {
        type: "raster",
        tiles: [SATELLITE_IMAGERY_URL],
        tileSize: 256,
        maxzoom: 19,
        attribution: SATELLITE_ATTRIBUTION,
      },
      [SOURCE_ID]: vectorSource(),
    },
    layers: [
      {
        id: "imagery",
        type: "raster",
        source: "imagery",
        paint: { "raster-opacity": 1 },
      },
      ...applyProjectFilters(
        basemapLayers(SOURCE_ID, namedTheme("dark"), {
          labelsOnly: true,
          lang,
        }) as StyleSpecification["layers"],
      ),
    ],
  };
}

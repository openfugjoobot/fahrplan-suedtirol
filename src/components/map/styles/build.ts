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
 * Ab welchem Rang ein Ortsname gezeichnet wird.
 *
 * Gemessen (z14, Bozen; `querySourceFeatures` im Ausschnitt): 224 der 240
 * Ortsnamen haben Rang 1–3 — Hofnamen (Eder, Egger, Glöggl …), die Protomaps
 * selbst erst spaeter zeigt. Gemeinden ab 4: Rentsch (Stadtviertel, `village`,
 * 4), Leifers 6, Brixen 7, Bozen 8. Grenze 4 ist damit die Trennlinie
 * zwischen „Gemeinde” und „Hof/Weiler”.
 */
export const MIN_PLACE_RANK = 4;

/**
 * Zusatz-Rang fuer alles, was kleiner als eine Gemeinde ist.
 *
 * Protomaps rankt nach Einwohnern; Bozen liegt bei 8, Rentsch (Stadtviertel,
 * `village`) ebenfalls bei 4 — die Zahl allein unterscheidet sie also nicht.
 * Deshalb kommt bei `village`/`hamlet`/`suburb`/`quarter` ein Strafzuschlag
 * obendrauf: sie werden gezeichnet, aber erst wenn Platz uebrig ist.
 */
const SUBPLACE_PRIORITY_PENALTY = 10;

/**
 * Schaltet POIs und Stadtteile stumm und gewichtet Ortsnamen.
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
      Ortsnamen — der Stand, plus die Sackgassen (alles in der Vorschau
      gemessen, nicht geraten):

      1. `[">=", ["get", "population_rank"], 0]` im Layer-`filter` → 0 Labels.
      2. `text-size` mit `case` → unzulaessig (zoom nur unter step/interpolate).
      3. `text-field` mit `case` auf den Rang → Bozen und Rentsch verschwunden.
         MapLibres Kollisionslogik sortiert Symbole nach dem statisch
         bestimmbaren `text-field`; ein `case`, das je Feature verschiedene
         Ausdruecke liefert, nimmt sie aus der Reihenfolge. Ergebnis: 1–2
         Labels pro Ansicht, und die zufaelligen.
      4. `symbol-sort-key` allein reicht nicht: sortieren beeinflusst nur, wer
         sich bei Ueberlappung durchsetzt, nicht wer ueberhaupt kommen darf.
         Bei z14 standen deshalb 44 Weilernamen (Eder, Egger, Glöggl …) im Bild.
      5. Rang in `text-allow-overlap` → Style bricht ab: „data expressions not
         supported" (die Eigenschaft kennt per Spezifikation nur `true`/`false`).
      6. `minzoom` in `layout` → „unknown property": `minzoom` ist eine
         Layer-Eigenschaft, kein Layout-Feld.
      7. `minzoom` auf Layer-Ebene mit `case` → „number expected, array
         found": `minzoom` ist eine STATISCHE Eigenschaft, keine Expression.
      8. `text-field` mit `case` auf den Rang, Vorlage im zweiten Zweig →
         Bozen und Rentsch wieder da, aber z14 nur noch zwei Namen: die
         Vorlage formatiert Doppelnamen ueber `format`, und `format` darf
         nicht in einem `case` stehen. MapLibre verwirft solche Labels still.

      Jetzt (Stand 03:45): `text-field` bleibt komplett die Vorlage, Bozen und
      Rentsch sind wieder da. Offen: bei z14 stehen die Hofnamen (Rang 1–3)
      noch mit im Bild, nur schwaecher sortiert. Grund siehe MIGRATION.md —
      jeder Rang-Filter kollidiert mit einer Einschraenkung dieser Quelle.
    */
    if (l.id === "places_locality") {
      return {
        ...l,
        filter: ["==", ["get", "kind"], "locality"],
        layout: {
          ...(layout ?? {}),
          "symbol-sort-key": [
            "+",
            ["to-number", ["get", "population_rank"], 0],
            [
              "case",
              [
                "in",
                ["get", "kind"],
                ["literal", ["village", "hamlet", "suburb", "quarter"]],
              ],
              SUBPLACE_PRIORITY_PENALTY,
              0,
            ],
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

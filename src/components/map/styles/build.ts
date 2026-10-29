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
 * Welche Ortsnamen gezeichnet werden — drei Layer, drei statische Filter.
 *
 * Der Umweg ist teuer gelernt: die Vorlage hat EINEN Layer `places_locality`
 * fuer alles, was `kind == locality` ist (Bozen genauso wie der Hof
 * „Egger“). Zahlenfilter auf `population_rank` liefern auf dieser
 * Vektorkachel-Quelle 0 Features, `minzoom` ist statisch, und `case` im
 * `text-field` verwirft `format` still. Was messbar funktioniert, sind
 * String-Vergleiche auf `kind_detail`:
 *
 *   - `locality`  → Gemeinde/Stadt (Bozen, Meran, Brixen …), Rang 6–8
 *   - `village`   → Stadtviertel/Dorf, Rang 4 bzw. hoeher (Rentsch)
 *   - `hamlet`/`suburb`/`quarter` → erst ab z15 und blass (Hoefe, Weiler)
 *
 * Gemessen im Ausschnitt Bozen z14: von 226 `locality`-Features haben 214
 * `kind_detail: "hamlet"` und Rang 1–3. Genau die waren im Bild.
 */
const PLACE_NAME_DETAILS = {
  locality: ["locality", "city"],
  village: ["village", "suburb", "quarter"],
  hamlet: ["hamlet", "isolated_dwelling"],
} as const;

/**
 * Schriftgroesse fuer Ortsnamen, je nach Detail und Zoom.
 *
 * Bewusst ohne `population_rank`: das Feld ist im Style-Spec nur als
 * Eigenschaft erlaubt, wo MapLibre es statisch auswerten kann — in
 * `text-size` innerhalb von `interpolate` funktioniert es, aber die Vorlage
 * liefert dann ab z10 den Wert 0 fuer Raenge unter 9, also unsichtbare
 * Gemeinden. Feste Werte sind hier robuster und lesbarer.
 */
const PLACE_TEXT_SIZE: Record<keyof typeof PLACE_NAME_DETAILS, unknown> = {
  locality: ["interpolate", ["linear"], ["zoom"], 6, 11, 10, 13, 14, 15, 18, 18],
  village: ["interpolate", ["linear"], ["zoom"], 8, 10, 12, 12, 14, 12, 18, 13],
  hamlet: ["interpolate", ["linear"], ["zoom"], 15, 10, 18, 12],
};

/**
 * Baut einen eigenen Ortsnamen-Layer auf der `places`-Quelle.
 *
 * `text-field` waehlen wir selbst (`name:<lang>` mit Rueckfall auf `name`),
 * damit Sprachwahl und Doppelnamen unter unserer Kontrolle bleiben und kein
 * `format` in einem `case` landet.
 */
function placeLabel(
  id: string,
  detail: keyof typeof PLACE_NAME_DETAILS,
  lang: MapLang,
): StyleSpecification["layers"][number] {
  const layer: Record<string, unknown> = {
    id,
    type: "symbol",
    source: SOURCE_ID,
    "source-layer": "places",
    filter: ["in", ["get", "kind_detail"], ["literal", [...PLACE_NAME_DETAILS[detail]]]],
    layout: {
      /*
        Bewusst EIN Name pro Label, in der Zielsprache, ohne `format`:
        zwei Zeilen (Ziel- und lokaler Name) verdoppelten die Labelhoehe, und
        die Namen ueberlappten sich im Bild („Rentsch - Rencio“ ueber
        „Rentsch“, gemessen 04:25 bei z14). Einzeilig bleibt die Karte ruhig,
        und Bozen/Meran sind in der jeweiligen Sprache eindeutig. Der lokale
        Name steht weiter in `properties.name` fuer Popups.
      */
      "text-field": ["coalesce", ["get", `name:${lang}`], ["get", "name"]],
      "text-font": ["Noto Sans Regular"],
      /*
        Kein `text-max-width`: die Vorlage setzt 7, und MapLibre bricht dann
        „Bolzano - Bozen“ in zwei Zeilen um — genau ein Label, das im
        Kollisionswettbewerb zwei Plaetze belegt und andere verdraengt.
        Einzeilig, dafuer grosszuegiger `text-padding`.
      */
      "text-size": PLACE_TEXT_SIZE[detail],
      "text-padding": detail === "hamlet" ? 6 : 8,
      "text-justify": "auto",
      "text-anchor": "center",
      /*
        Reihenfolge im Kollisionswettbewerb: Gemeinden zuerst. Der Wert ist
        statisch pro Layer — ein Sortier-Schluessel pro Feature hat hier
        nichts zu suchen, er wuerde nur die Vorlage nachbauen.
      */
      "symbol-sort-key": detail === "locality" ? 0 : detail === "village" ? 1 : 2,
    },
    paint: {
      "text-color": ["get", "__unused"],
      "text-halo-color": ["get", "__unused"],
      "text-halo-width": 1,
    },
  };
  if (detail === "hamlet") layer.minzoom = 15;
  return layer as StyleSpecification["layers"][number];
}

/**
 * Ersetzt den Vorlagen-Layer `places_locality` durch drei eigene Layer und
 * uebernimmt deren Farben aus `themeFor()` (die Palette steckt in der
 * Vorlage, nicht in den Overrides).
 */
function replaceLocalityLayer(
  layers: StyleSpecification["layers"],
  lang: MapLang,
): StyleSpecification["layers"] {
  const template = layers.find((l) => l.id === "places_locality") as
    | (StyleSpecification["layers"][number] & { paint?: Record<string, unknown> })
    | undefined;
  const paint = {
    "text-color": template?.paint?.["text-color"] ?? "#5c5c5c",
    "text-halo-color": template?.paint?.["text-halo-color"] ?? "#e0e0e0",
    "text-halo-width": 1,
  };

  const built = (["locality", "village", "hamlet"] as const).map((detail) => {
    const layer = placeLabel(`places_${detail}_label`, detail, lang) as unknown as Record<
      string,
      unknown
    >;
    layer.paint = { ...paint };
    return layer as unknown as StyleSpecification["layers"][number];
  });

  return layers.flatMap((l) => (l.id === "places_locality" ? built : [l]));
}

/**
 * Schaltet POIs und Stadtteile stumm.
 *
 * `light`/`dark` bringen Haltestellensymbole und Sehenswuerdigkeiten mit.
 * Die Haltestellen kommen bei uns aus der EFA-API und liegen nach
 * OSM-Geometrie versetzt; doppelt waeren sie schlimmer als gar nicht.
 */
function applyProjectFilters(
  layers: StyleSpecification["layers"],
  lang: MapLang,
): StyleSpecification["layers"] {
  const withPlaces = replaceLocalityLayer(layers, lang);
  return withPlaces.map((l) => {
    if (l.type !== "symbol") return l;
    const layout = ("layout" in l ? l.layout : undefined) as Record<string, unknown> | undefined;
    if (l.id === "pois" || l.id === "places_subplace") {
      return {
        ...l,
        layout: { ...(layout ?? {}), "icon-image": "", "text-field": "" },
      } as StyleSpecification["layers"][number];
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
    layers: applyProjectFilters(layers, lang),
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
        lang,
      ),
    ],
  };
}

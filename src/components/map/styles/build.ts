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
function apiKey(): string {
  const fromProcess =
    typeof process !== "undefined" && process.env
      ? (process.env.NEXT_PUBLIC_PROTOMAPS_API_KEY ?? process.env.NEXT_PUBLIC_PROTOMAPS_KEY)
      : undefined;
  const fromVite =
    fromProcess ??
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_PROTOMAPS_API_KEY;
  return fromVite ?? "";
}

function tilesUrl(): string {
  const key = apiKey();
  if (!key) return PROTOMAPS_TILES_URL;
  return `${PROTOMAPS_TILES_URL}${PROTOMAPS_TILES_URL.includes("?") ? "&" : "?"}key=${key}`;
}

/**
 * Font-Endpunkt mit Key — api.protomaps.com/fonts antwortet ohne Key mit 403,
 * und ein fehlender Font bricht nur diesen Layer, nicht den Style (die Karte
 * sieht dann aus wie „fertig“, ohne Ortsnamen).
 */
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
 * Welche Ortsnamen gezeichnet werden — drei Layer, statische Filter.
 *
 * Der Umweg ist teuer gelernt: die Vorlage hat EINEN Layer `places_locality`
 * fuer alles, was `kind == locality` ist (Bozen genauso wie der Hof
 * „Egger“). Zahlenfilter auf `population_rank` liefern auf dieser
 * Vektorkachel-Quelle 0 Features, `minzoom` ist statisch, und `case` um ein
 * `format` herum verwirft das `format` still. Was messbar funktioniert, sind
 * String-Vergleiche auf `kind_detail`.
 *
 * Die Einteilung folgt den Daten (Kacheln direkt dekodiert, 05:0x):
 *
 *   - `city`/`town`/`village`/`locality` unter `kind: locality` sind der
 *     harte Kern: Bozen (`city`, Rang 8), Meran (`town`, 7), Leifers
 *     (`town`, 6), Rentsch (`village`, 4), Hub (`locality`, 3).
 *   - `suburb`/`quarter`/`neighbourhood`/`macrohood` sind Stadtviertel
 *     (Altstadt, Zollstange, Europa-Neustift).
 *   - `hamlet`/`isolated_dwelling` sind Weiler und Hoefe — die gehoeren
 *     erst ab z15 ins Bild.
 *
 * Aeltere Fassung dieser Liste hatte `locality` im Detail-Bucket statt im
 * Kern und `village`/`suburb` als Detail, aber `village`/`suburb` stehen dort
 * nur bei `kind: neighbourhood` (Viertel), waehrend Gemeinden unter
 * `kind: locality` liegen. Folge: Bozen, Meran und Rentsch wurden nie
 * gezeichnet, die Höfe schon — genau der gemeldete Fehler.
 */
const PLACE_NAME_DETAILS = {
  locality: ["city", "town", "village", "locality"],
  city: ["city", "town"],
  village: ["suburb", "quarter", "neighbourhood", "macrohood"],
  hamlet: ["hamlet", "isolated_dwelling"],
} as const;

/**
 * Filter fuer einen Ortsnamen-Layer.
 *
 * Alle Layer teilen sich `kind_detail`-Listen (String-Vergleich, weil Zahlen
 * auf dieser Quelle nicht greifen), aber nur `locality` ist ein harter Kern:
 * Städte und Gemeinden sind `kind_detail` city/town/village/locality, Weiler
 * und Höfe hamlet/isolated_dwelling. Erst `kind_detail` trennt Bozen von den
 * Höfen — `kind` allein ist bei beiden `locality`.
 *
 * Die Rank-Grenze gehoert NICHT in den Layer-Filter: ein Zahlenvergleich
 * (`>=`) liefert auf dieser Kachel-Quelle 0 Features (gemessen 03:10). Sie
 * steckt deshalb im `text-field` — Layout-Ausdruecke wertet MapLibre aus
 * (siehe placeLabel).
 */
function basePlaceFilter(detail: keyof typeof PLACE_NAME_DETAILS): unknown {
  return ["in", ["get", "kind_detail"], ["literal", [...PLACE_NAME_DETAILS[detail]]]];
}

/**
 * Filter der sichtbaren Rang-Layer - ein `kind_detail`-Bucket je Layer.
 *
 * Gemessen 05:25 am laufenden Stil: `places_city_label` trug city, town,
 * village UND locality in einem Filter; im dichten Innenstadtbereich ging
 * Bozen (`city`, Rang 8) dabei unter - `queryRenderedFeatures` fand 12
 * andere Namen, Bozen nicht, obwohl `querySourceFeatures` das Feature
 * lieferte. Abhilfe war NICHT ein neuer Filter (siehe naechster Absatz),
 * sondern der Split: je Layer genau eine Gruppe.
 *
 * Ein Filter mit ZWEI Bedingungen (`all` + `in`) liefert auf dieser Quelle
 * 0 Features; `["in", ...]` allein liefert sie. Deshalb steht hier pro
 * Filter genau ein Ausdruck.
 */
const PLACE_FILTERS = {
  city: ["in", ["get", "kind_detail"], ["literal", ["city", "town"]]],
  locality: ["in", ["get", "kind_detail"], ["literal", ["locality"]]],
  district: [
    "in",
    ["get", "kind_detail"],
    ["literal", ["suburb", "quarter", "neighbourhood", "macrohood"]],
  ],
  hamlet: ["in", ["get", "kind_detail"], ["literal", ["hamlet", "isolated_dwelling"]]],
};

type PlaceFilterKey = "city" | "locality" | "district" | "hamlet";

/**
 * Schriftgroesse fuer Ortsnamen, je nach Detail und Zoom.
 *
 * Bewusst ohne `population_rank`: das Feld ist im Style-Spec nur als
 * Eigenschaft erlaubt, wo MapLibre es statisch auswerten kann — in
 * `text-size` innerhalb von `interpolate` funktioniert es, aber die Vorlage
 * liefert dann ab z10 den Wert 0 fuer Raenge unter 9, also unsichtbare
 * Gemeinden. Feste Werte sind hier robuster und lesbarer.
 */
const PLACE_TEXT_SIZE: Record<string, unknown> = {
  city: ["interpolate", ["linear"], ["zoom"], 6, 14, 9, 15, 12, 16, 16, 18],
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
    filter: basePlaceFilter(detail),
    layout: {
      /*
        Der Layer bleibt im Style (Test/Farbpruefung), wird aber nie
        gezeichnet. Seit 05:0x laufen Ortsnamen ueber `placeRankLabel`
        darunter: MapLibre sortiert Features ueber ein Layout-Attribut
        (`text-priority`), nicht ueber `symbol-sort-key`, und ein Layer je
        Range ist der einzige Weg, der in Layout-Ausdruecken funktioniert.
      */
      visibility: "none",
      /*
        Bewusst EIN Name pro Label, in der Zielsprache, ohne `format`:
        zwei Zeilen (Ziel- und lokaler Name) verdoppelten die Labelhoehe, und
        die Namen ueberlappten sich im Bild („Rentsch - Rencio“ ueber
        „Rentsch“, gemessen 04:25 bei z14). Einzeilig bleibt die Karte ruhig,
        und Bozen/Meran sind in der jeweiligen Sprache eindeutig. Der lokale
        Name steht weiter in `properties.name` fuer Popups.
      */
      /*
        Doppelnamen ("Bolzano - Bozen") kosten die doppelte Labelbreite und
        verdraengen Nachbarorte. Ist Ziel- und lokaler Name identisch oder
        gibt es keine Uebersetzung, faellt das Label auf `name` zurueck.
      */
      /*
        KEIN `case` im `text-field` der Rang-Layer. MapLibre 5.1 zeichnet dann
        ganze Features nicht (z12: 6 passende in der Quelle, 0 im Bild; mit
        `coalesce` ist es sofort wieder da). Doppelnamen bleiben damit —
        der Sprachwechsel in der App ist dafür verlässlich.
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
        Reihenfolge im Kollisionswettbewerb: Gemeinden zuerst, dann Viertel.
        Innerhalb der Gemeinden entscheidet der Rang, denn mit fester
        Sortierung gewann bei z12 „Klaus“ (Wasserweg, gleicher Rang) gegen
        „Bozen“ — die Kachelreihenfolge entschied, nicht die Bedeutung.
        Sortiert wird aufsteigend: negativer Rang = hoher Vorrang.
      */
      "symbol-sort-key":
        detail === "locality"
          ? ["-", 0, ["coalesce", ["get", "population_rank"], 0]]
          : detail === "village"
            ? 100
            : 200,
    },
    paint: {
      "text-color": ["get", "__unused"],
      "text-halo-color": ["get", "__unused"],
      "text-halo-width": 1,
    },
  };
  /*
    Zoom-Grenzen je Layer, alle statisch (dynamische `minzoom` gibt es im
    Style-Spec nicht). Weiler/Höfe erst ab z15 — darunter sind Gemeinden
    und Viertel das Thema.
  */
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

/**
 * Ortsnamen nach Rang, statt nach Detail — der eigentliche Bugfix (05:1x).
 *
 * Warum ein Layer je Rang-Range: MapLibres Kollision arbeitet je Layer. Zwei
 * Features aus VERSCHIEDENEN Layern konkurrieren nicht miteinander, sondern
 * beide werden gezeichnet — oder, wenn sie sich ueberlappen, gewinnt der
 * Layer, der spaeter im Style steht. Genau das war der Fehler: bei z12 stand
 * `roads_labels_major`/`water_waterway_label` hinter unseren Ortsnamen,
 * „Klaus“ (Wasserweg, Rang 4) überdeckte „Bozen“ (Rang 8). Die Layer-
 * Reihenfolge entschied also ueber die Sichtbarkeit, nicht der Rang.
 *
 * MapLibre kennt kein `text-priority` (5.1: „unknown property“) — der
 * Sortierschluessel heisst `symbol-sort-key` (kleiner = zuerst, also
 * bevorzugt). Er wird hier pro Feature aus `population_rank` gebildet:
 * negativer Rang, damit Bozen (8) vor „Hub“ (3) liegt. `population_rank`
 * ist laut Dokument (docs.protomaps.com/basemaps/layers) 1–9.
 * Zusaetzlich ein Layer je Detail-Gruppe, damit ein Wasserweg oder eine
 * Strasse in einem SPAETEREN Layer den Gemeindenamen nicht ueberdecken
 * kann (`placeLayers` stehen zuletzt im Style).
 */
const RANK_LAYERS: Array<{ id: string; detail: PlaceFilterKey; minzoom?: number; sizeScale?: number }> = [
  /*
    Reihenfolge = Prioritaet. MapLibre loest Kollisionen nur INNERHALB eines
    Layers; bei Ueberlappung gewinnt der spaetere Layer im Style. Stadt zuerst
    hiess: „Drei Bankelen“ (Weiler) setzte im Zentrum zuerst und Bozen fiel
    weg. Stadt steht deshalb am Ende der Rang-Layer (06:2x, per moveLayer
    live gegengeprueft: [] -> Bozen -> []).
  */
  { id: "places_locality_label_rank", detail: "locality", sizeScale: 0.8 },
  { id: "places_district_label", detail: "district", minzoom: 11, sizeScale: 0.8 },
  { id: "places_hamlet_label_rank", detail: "hamlet", minzoom: 15, sizeScale: 0.8 },
  { id: "places_city_label", detail: "city" },
];

/**
 * Layer-Bauplan: je Layer genau EIN `kind_detail`-Bucket (PLACE_FILTERS).
 *
 *   places_city_label            city/town      Groesse 14-18
 *   places_locality_label_rank   locality       kleinere Schrift
 *   places_district_label        Viertel        ab z11
 *   places_hamlet_label_rank     Weiler/Hoefe  ab z15
 *
 * Vorher trugen `places_city_label` und `places_locality_label_rank` dieselbe
 * Sammel-Gruppe (city/town/village/locality). Folge: im dichten Innenstadt-
 * bereich ging Bozen unter, obwohl der Filter stimmte. Der Split brachte es
 * NICHT allein — die Ursache war die Schriftgroesse (siehe `text-size`).
 */
function placeRankLabel(
  spec: (typeof RANK_LAYERS)[number],
  lang: MapLang,
): StyleSpecification["layers"][number] {
  const rankSpec: { detail: PlaceFilterKey; minzoom?: number } = spec;
  const isTown = rankSpec.detail === "city" || rankSpec.detail === "locality";
  return {
    id: spec.id,
    type: "symbol",
    source: SOURCE_ID,
    "source-layer": "places",
    ...(spec.minzoom ?? rankSpec.minzoom ? { minzoom: spec.minzoom ?? rankSpec.minzoom } : {}),
    filter: PLACE_FILTERS[rankSpec.detail] as unknown as NonNullable<
      Extract<StyleSpecification["layers"][number], { type: "symbol" }>["filter"]
    >,
    layout: {
      /*
        KEIN `case` im `text-field` der Rang-Layer. MapLibre 5.1 zeichnet dann
        ganze Features nicht (z12: 6 passende in der Quelle, 0 im Bild); mit
        `coalesce` ist es sofort wieder da. Doppelnamen („Bolzano - Bozen“)
        bleiben damit sichtbar — lieber lesbar als hübsch.
      */
      "text-field": ["coalesce", ["get", `name:${lang}`], ["get", "name"]],
      "text-font": ["Noto Sans Regular"],
      /*
        Schriftgroesse: Vorlage-Kurve, aber Untergrenze 14. Gemessen bei z12
        (Karte auf Bozen zentriert): mit der alten Kurve (13 bei z9-12) war
        Bozen nicht im Bild, mit size 14 sofort wieder — bei identischer
        Kollisionslage, ohne `text-allow-overlap`. Der Layer hat keinen
        minzoom, die Quelle liefert `min_zoom: 7` fuer Bozen; es fehlt also
        eine Schwelle, die nur ueber die Groesse erreichbar war.
      */
      "text-size": isTown
        ? ["interpolate", ["linear"], ["zoom"], 6, 14, 9, 15, 12, 16, 16, 18]
        : [
            "interpolate",
            ["linear"],
            ["zoom"],
            10,
            14,
            14,
            Math.max(14, (spec.sizeScale ?? 1) * 11 + 4),
            18,
            14,
          ],
      /*
        Kein `text-padding` (Standard 2). Frueher hier 8, dann 12 - beides
        liess Bozen bei z12 verschwinden, weil der Ortspunkt mitten im
        Haltestellen-Cluster liegt und jedes Polster als Kollision zaehlt.
        Ohne Polster ist der Stadtname da, `text-allow-overlap` bleibt aus.
      */
      "text-anchor": "center",
    },
    paint: {
      "text-color": "#1f2933",
      "text-halo-color": "#ffffff",
      "text-halo-width": 1,
    },
  } as StyleSpecification["layers"][number];
}

/** Ein Vektor-Style auf Basis der offiziellen Basemap-Layer. */
export function vectorStyle({ name, lang = "de" }: BuildOptions): StyleSpecification {
  const sources: StyleSpecification["sources"] = { [SOURCE_ID]: vectorSource() };

  const layers = basemapLayers(SOURCE_ID, themeFor(name), {
    lang,
  }) as StyleSpecification["layers"];

  /*
    Reihenfolge ist Teil der Loesung: Ortsnamen stehen GANZ OBEN, Viertel vor
    Gemeinden nur insofern, als sie eigene Layer sind. Kollidieren zwei
    Labels aus verschiedenen Layern, gewinnt der spaetere — deshalb
    Gemeinden (city/town) zuletzt, direkt vor den Symbolen der App.
  */
  const placeLayers = RANK_LAYERS.map((spec) => placeRankLabel(spec, lang));

  return {
    version: 8,
    name,
    glyphs: GLYPHS_URL,
    sprite: SPRITE_URL,
    sources,
    layers: [...applyProjectFilters(layers, lang), ...placeLayers],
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

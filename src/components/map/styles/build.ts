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
 * mehr. Flaechen verschwinden ueber die Palette (gleiche Farbe wie der
 * Untergrund), Beschriftungen ueber ein leeres `text-field` (siehe
 * `applyProjectFilters`) — nicht per Filter.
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
 * Schaltet POIs, Stadtteile und Hausnummern stumm.
 *
 * `light`/`dark` bringen Haltestellensymbole und Sehenswuerdigkeiten mit.
 * Die Haltestellen kommen bei uns aus der EFA-API und liegen nach
 * OSM-Geometrie versetzt; doppelt waeren sie schlimmer als gar nicht.
 * Stadtteile stehen dicht und kosten Platz, ohne bei der Suche zu helfen.
 * Hausnummern (`address_label`, ab z18) haben in der Fahrplanauskunft keinen
 * Nutzen und standen am Desktop ueber den Haltestellen (gemeldet 18.12.).
 *
 * Ortsnamen sind bewusst NICHT angefasst: der Layer der Vorlage macht das
 * selbst (Sprache, Rang, Groesse, Kollisionen). Eigene Label-Layer haben
 * sich als Sackgasse erwiesen — MapLibre loest Kollisionen nur innerhalb
 * eines Layers, und jeder Eingriff zog drei neue Fehler nach sich.
 */
function applyProjectFilters(
  layers: StyleSpecification["layers"],
): StyleSpecification["layers"] {
  return layers.map((l) => {
    if (l.type !== "symbol") return l;
    const layout = ("layout" in l ? l.layout : undefined) as Record<string, unknown> | undefined;
    if (l.id === "pois" || l.id === "places_subplace" || l.id === "address_label") {
      return {
        ...l,
        layout: { ...(layout ?? {}), "icon-image": "", "text-field": "" },
      } as StyleSpecification["layers"][number];
    }
    if (l.id === "places_locality") {
      /*
        Weiler und Hoefe nach hinten sortieren, statt sie zu verstecken
        (Wunsch 30.10.: „eigentlich nur Staedte und Doerfer sehen").

        Ein FILTER scheidet aus — gemessen 30.10.: mit
        `kind_detail in [city, locality, village]` waren alle Hofnamen weg, aber
        auch Bozen, Rondell, Kardaun, Kampenn, Pigner, Mila und Virgl. MapLibre
        loest Kollisionen nur innerhalb eines Layers, und die Vorlage staffelt
        den Platz nach `population_rank`; ohne die Hoefe ruecken die
        Strassennamen nach und verdraengen die Ortschaften.

        Mit `symbol-sort-key` bleibt der Layer vollstaendig: er gewinnt jeden
        Wettbewerb um Platz nach dem Schluessel, und Hofnamen duerfen nur noch
        Luecken fuellen, die sonst leer blieben. Genau das war schon vor dem
        MapLibre-Umbau die Loesung — hier kommt sie zurueck.
      */
      const detail = ["get", "kind_detail"];
      const gewicht = (kind: string) => ["case", ["==", detail, kind], 1, 0];
      return {
        ...l,
        layout: {
          ...(layout ?? {}),
          /*
            Stadt 0, Dorf 10, Rest 20, Weiler/Hof 30, alles Unbekannte 40.
            Kleinere Zahl gewinnt. Summen aus `+` (kein `any`/`all`): das
            laesst sich auch auf Kachel-Quellen auswerten, anders als
            Zahlenvergleiche im `filter` (dort: 0 Labels, gemessen 30.10.).
          */
          "symbol-sort-key": [
            "+",
            ["*", 0, gewicht("city")],
            ["*", 10, gewicht("village")],
            ["*", 20, gewicht("locality")],
            ["*", 30, gewicht("hamlet")],
            ["*", 30, gewicht("isolated_dwelling")],
            ["*", 40, gewicht("farm")],
          ],
        },
      } as unknown as StyleSpecification["layers"][number];
    }
    return l;
  });
}

/**
 * Ortsnamen groesser — eine Ebene hoeher als die Vorlage sie staffelt.
 *
 * Hintergrund (Wunsch 30.10.): „ich will eigentlich nur Staedte und Doerfer
 * sehen". Genau die sind schon da; sie gehen aber unter, weil die Vorlage
 * `text-size` nach `population_rank` spreizt: ab Rang 9 (Bozen, Meran, Brixen)
 * 20–22 px, ab Rang 11 (die meisten Fraktionen) nur 11–12 px — kleiner als der
 * Haltestellenname daneben.
 *
 * Deshalb: die `zoom`-Stufen der Vorlage zwei Stufen nach vorne. Was die
 * Vorlage bei z15 zeichnet, steht hier schon bei z13. Das ist der erlaubte Weg
 * (`zoom` darf nur in `interpolate`/`step` stehen); ein `*` um den Ausdruck
 * herum quittiert MapLibre mit „zoom expression may only be used as input to a
 * top-level step or interpolate" (gemessen 30.10.).
 *
 * Kein eigener Layer und kein Filter auf `kind_detail`: beides hat am
 * 29./30.10. nur neue Ausfaelle erzeugt — Kollisionen loest MapLibre nur
 * INNERHALB eines Layers.
 */
export function applyPlaceLabels(
  layers: StyleSpecification["layers"],
): StyleSpecification["layers"] {
  return layers.map((l) => {
    if (l.type !== "symbol" || l.id !== "places_locality") return l;
    const layout = ("layout" in l ? l.layout : undefined) as Record<string, unknown> | undefined;
    const size = layout?.["text-size"] as unknown;
    if (!Array.isArray(size) || size[0] !== "interpolate") return l;

    /*
      `["interpolate", ["linear"], ["zoom"], z0, Fo0, z1, Fo1, …]` — die
      Stuetzstellen (Index 3, 5, 7, …) ruecken um ZWEI Zoomstufen nach vorn.
      Damit zeigt die Karte bei z13 die Groesse, die die Vorlage fuer z15
      vorsieht (Wunsch 30.10.: „noch eine Stufe nach vorne").
    */
    const stufen = size.slice(3) as unknown[];
    const verschoben = stufen.map((wert, i) => (i % 2 === 0 ? Math.max(0, Number(wert) - 2) : wert));
    /* Erste Stufe nicht unter 0 rutschen lassen und Monotonie wahren. */
    for (let i = 2; i < verschoben.length; i += 2) {
      if (Number(verschoben[i]) <= Number(verschoben[i - 2])) {
        verschoben[i] = Number(verschoben[i - 2]) + 0.5;
      }
    }

    return {
      ...l,
      layout: {
        ...layout,
        "text-size": [size[0], size[1], size[2], ...verschoben],
      },
    } as StyleSpecification["layers"][number];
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
    layers: applyPlaceLabels(applyProjectFilters(layers)),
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
      ...applyPlaceLabels(
        applyProjectFilters(
          basemapLayers(SOURCE_ID, namedTheme("dark"), {
            labelsOnly: true,
            lang,
          }) as StyleSpecification["layers"],
        ),
      ),
    ],
  };
}

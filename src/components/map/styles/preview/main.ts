import * as ml from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { styleFor } from "../index";
import { LIGHT } from "../palette.generated";
import type { MapLang } from "../build";
import type { Layer } from "@/components/map/mapLayer";
import { fetchPins, pinColors, pinKind } from "./pins";
import {
  endpointsOf,
  legColors,
  legsToFeatures,
  stopFeaturesOf,
  LEG_OUTLINE_COLOR,
} from "./route";

/**
 * Vorschau der vier Kartenstile.
 *
 * Der Key kommt aus der Vite-Umgebung (VITE_PROTOMAPS_API_KEY, gesetzt aus
 * .env.local beim Start). Kein URL-Parameter mehr, kein Cache-Buster: Vite
 * liefert Module bei jeder Aenderung frisch aus.
 */

const API_KEY = import.meta.env.VITE_PROTOMAPS_API_KEY ?? "";

const status = document.getElementById("status") as HTMLDivElement;
const say = (msg: string, err = false) => {
  status.textContent = msg;
  status.className = err ? "err" : "";
};

/**
 * Key in die Kachel-URL jeder Vektorquelle einsetzen — nur als Sicherheitsnetz.
 *
 * `build.ts` haengt den Key seit heute selbst an (aus NEXT_PUBLIC_… bzw. der
 * Vite-Umgebung). Doppelt darf er nicht werden: `?key=A&key=B` quittiert
 * api.protomaps.com mit 403 und die Karte bleibt leer. Deshalb wird nur
 * ergaenzt, wenn noch keiner dransteht.
 */
function withKey(style: ReturnType<typeof styleFor>) {
  const out = structuredClone(style);
  for (const src of Object.values(out.sources ?? {})) {
    const s = src as { tiles?: string[] };
    if (s && Array.isArray(s.tiles)) {
      s.tiles = s.tiles.map((u) =>
        u.includes("api.protomaps.com") && API_KEY && !u.includes("key=")
          ? `${u}${u.includes("?") ? "&" : "?"}key=${API_KEY}`
          : u,
      );
    }
  }
  return out;
}

const MapCtor = (ml as unknown as { Map: typeof ml.Map }).Map;
if ("setWorkerUrl" in ml && typeof ml.setWorkerUrl === "function") {
  ml.setWorkerUrl(
    new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href,
  );
}

let current: Layer = "standard";
/*
  Sprache der Kartennamen. Kommt in der App aus derselben Locale wie die
  Oberflaeche; hier ueber die URL waehlbar (?lang=it), damit sich alle drei
  Sprachen ohne Umbau pruefen lassen.
*/
const LANGS: MapLang[] = ["de", "it", "en"];
const lang: MapLang = (() => {
  const raw = new URLSearchParams(location.search).get("lang");
  return LANGS.includes(raw as MapLang) ? (raw as MapLang) : "de";
})();
/*
  `hash: false` im Stil: der MapLibre-Standard setzt beim Laden
  `#zoom/lat/lng` in die URL. In der Vorschau zerlegte das den Query-String
  (`?lang=de#14/46.50/11.35`), ein Reload verlor dann `from`/`to` — die Route
  blieb nach dem ersten Rendern aus. Die App braucht den Hash nicht.
*/
const map = new MapCtor({
  container: "map",
  hash: false,
  style: withKey(styleFor(current, lang)),
  center: [11.3548, 46.4983],
  zoom: 14,
  attributionControl: { compact: true },
});

// Handle für Tests/Devtools.
(window as unknown as { __map: typeof map }).__map = map;

map.on("error", (e) => {
  const msg = (e as { error?: { message?: string } })?.error?.message ?? "Kartenfehler";
  say(`Fehler: ${msg}`, true);
});
/*
  ACHTUNG: `idle` feuert hier alle paar Sekunden wieder (Pins werden geladen,
  jede Pindaten-Aenderung ist ein neuer Frame). Ein einfaches `say` hier hat
  deshalb jede Fortschrittsmeldung ueberschrieben — die Route meldete
  „2 Etappen”, eine halbe Sekunde spaeter stand wieder „bereit · standard” da,
  und der Test las das als „Route fehlt”. Der Status wird nur noch gesetzt,
  solange noch keine Route da ist.
*/
let routeNote: string | null = null;
let statusNote: string | null = null;
map.on("idle", () => {
  say(routeNote ?? statusNote ?? `bereit · ${current}`);
});
map.on("load", () => {
  map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
  map.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-right");
  addPinLayers();
  addRouteLayers();
  addTripStopLayer();
  addEndpointLayer();
  raiseCityLabels();
  void loadPins();
  void loadDemoRoute();
});

for (const btn of document.querySelectorAll<HTMLButtonElement>("#bar button")) {
  btn.addEventListener("click", () => {
    const id = btn.dataset.style as Layer;
    if (!id || id === current) return;
    current = id;
    for (const b of document.querySelectorAll("#bar button")) {
      b.setAttribute("aria-pressed", String(b === btn));
    }
    say(`lade ${id} …`);
    map.setStyle(withKey(styleFor(id, lang)));
    /*
      setStyle raeumt alle Quellen und Layer weg — die Pins muessen danach
      neu aufgebaut werden, sonst sind sie nach dem Stilwechsel verschwunden.
    */
    map.once("styledata", () => {
      addPinLayers();
      addRouteLayers();
      addTripStopLayer();
      addEndpointLayer();
      raiseCityLabels();
      void loadPins();
      void loadDemoRoute();
    });
  });
}

/**
 * Stadtnamen ueber App-Layer heben.
 *
 * MapLibre loest Symbol-Kollisionen nur innerhalb eines Layers; bei gleicher
 * Prioritaet setzt der spaetere Layer zuerst. `stops-cluster-count` steht
 * mitten in Bozen und verdraengte „Bolzano - Bozen“ bei z12/13 — gemessen
 * 06:3x: Stadt-Layer allein sichtbar, mit Cluster-Zahl weg. Die App-Layer
 * wandern deshalb VOR den Stadt-Layer. Muss NACH allen `add*Layers()` laufen.
 */
function raiseCityLabels() {
  const anchor = map.getLayer("places_city_label") ? "places_city_label" : undefined;
  if (!anchor) return;
  for (const id of [
    "stops-cluster",
    "stops-cluster-count",
    "stops-point",
    "stops-label",
    "route-outline",
    "route-line",
    "route-endpoints",
  ]) {
    if (map.getLayer(id)) map.moveLayer(id, anchor);
  }
  /*
    Die drei uebrigen Rang-Layer stehen im Stil HINTER der Stadt (Stadt ist
    der letzte Rang-Layer). MapLibre setzt dann die Stadt vor den Weilern und
    die Weiler nehmen ihr den Platz — genau der Fehler. Sie werden deshalb
    vor die Stadt gehaengt, damit die Stadt zuletzt (also zuerst) setzt.
  */
  for (const id of [
    "places_locality_label_rank",
    "places_district_label",
    "places_hamlet_label_rank",
  ]) {
    if (map.getLayer(id)) map.moveLayer(id, anchor);
  }
}

/*
  --- Haltestellen -------------------------------------------------------

  Clustering nativ ueber eine GeoJSON-Quelle mit `cluster: true`. MapLibre
  bildet daraus Cluster-Eigenschaften (`point_count`, `point_count_abbreviated`),
  die drei Layer lesen: Kreise fuer Cluster, Text fuer die Zahl, Kreise fuer
  Einzelpunkte. Kein Plugin noetig — das Projekt nutzt bei Leaflet
  `markercluster`, hier ist es eingebaut.

  Geladen wird nach dem Kartenmittelpunkt: EFA liefert Pins im Radius um einen
  Punkt, nicht fuer einen Kartenausschnitt. Der Radius waechst mit dem Zoom, damit
  beim Herauszoomen nicht nur der Mittelpunkt-Bereich gefuellt ist.
*/

const PIN_SOURCE = "stops";
const RADIUS_BY_ZOOM = [
  [10, 12000],
  [12, 8000],
  [14, 4000],
  [16, 2000],
] as const;

let abort: AbortController | null = null;
let loadedFor = "";

function radiusForZoom(zoom: number): number {
  for (const [z, r] of RADIUS_BY_ZOOM) {
    if (zoom <= z) return r;
  }
  return 1500;
}

function emptyCollection() {
  return { type: "FeatureCollection" as const, features: [] };
}

function addPinLayers() {
  if (!map.getSource(PIN_SOURCE)) {
    map.addSource(PIN_SOURCE, {
      type: "geojson",
      data: emptyCollection(),
      cluster: true,
      clusterRadius: 44,
      clusterMaxZoom: 15,
      /*
        Die Summe je Gattung mitschicken: so kann der Cluster-Kreis die Farbe
        der haeufigsten Gattung tragen, statt fuer alle gleich auszusehen.
        MapLibre zaehlt nur Features, nicht Eigenschaften — deshalb `reduce`.
      */
      clusterProperties: {
        trains: ["+", ["case", ["==", ["get", "kind"], "train"], 1, 0]],
        buses: ["+", ["case", ["==", ["get", "kind"], "bus"], 1, 0]],
        cables: ["+", ["case", ["==", ["get", "kind"], "cableway"], 1, 0]],
      },
    });
  }

  const colors = pinColors(false);

  if (!map.getLayer("stops-cluster")) {
    map.addLayer({
      id: "stops-cluster",
      type: "circle",
      source: PIN_SOURCE,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": [
          "case",
          [">=", ["get", "trains"], ["get", "buses"]],
          colors.train,
          [">=", ["get", "cables"], ["get", "buses"]],
          colors.cableway,
          colors.bus,
        ],
        "circle-opacity": 0.18,
        "circle-stroke-color": [
          "case",
          [">=", ["get", "trains"], ["get", "buses"]],
          colors.train,
          [">=", ["get", "cables"], ["get", "buses"]],
          colors.cableway,
          colors.bus,
        ],
        "circle-stroke-width": 2,
        "circle-radius": [
          "step",
          ["get", "point_count"],
          16,
          10, 20,
          50, 26,
          200, 32,
        ],
      },
    });

    map.addLayer({
      id: "stops-cluster-count",
      type: "symbol",
      source: PIN_SOURCE,
      filter: ["has", "point_count"],
      layout: {
        "text-field": ["get", "point_count_abbreviated"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 12,
      },
      paint: {
        "text-color": [
          "case",
          [">=", ["get", "trains"], ["get", "buses"]],
          colors.train,
          [">=", ["get", "cables"], ["get", "buses"]],
          colors.cableway,
          colors.bus,
        ],
      },
    });

    map.addLayer({
      id: "stops-point",
      type: "circle",
      source: PIN_SOURCE,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 13, 4, 17, 7],
        "circle-color": [
          "match",
          ["get", "kind"],
          "train", colors.train,
          "cableway", colors.cableway,
          "replacement", colors.replacement,
          "walk", colors.walk,
          colors.bus,
        ],
        "circle-stroke-color": LIGHT.pinStroke,
        "circle-stroke-width": 1.5,
      },
    });

    map.addLayer({
      id: "stops-label",
      type: "symbol",
      source: PIN_SOURCE,
      filter: ["!", ["has", "point_count"]],
      minzoom: 15,
      layout: {
        "text-field": ["get", "name"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 11,
        "text-offset": [0, 1.1],
        "text-anchor": "top",
        "text-optional": true,
      },
      paint: { "text-color": LIGHT.label, "text-halo-color": LIGHT.labelHalo, "text-halo-width": 1.4 },
    });
  }
}

/** Pins fuer den aktuellen Mittelpunkt laden (entprellt ueber den Abort-Controller). */
async function loadPins() {
  const center = map.getCenter();
  const zoom = map.getZoom();
  const radius = radiusForZoom(zoom);
  const key = `${center.lat.toFixed(3)}:${center.lng.toFixed(3)}:${radius}`;
  if (key === loadedFor) return;
  loadedFor = key;

  abort?.abort();
  abort = new AbortController();

  statusNote = `lade Haltestellen …`;
  say(statusNote);
  try {
    const pins = await fetchPins(center.lat, center.lng, radius, abort.signal);
    const source = map.getSource(PIN_SOURCE) as { setData?: (d: unknown) => void } | undefined;
    source?.setData?.({
      type: "FeatureCollection",
      features: pins.map((p) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [p.lon, p.lat] },
        properties: { id: p.id, name: p.name, kind: pinKind(p.mot) },
      })),
    });
    statusNote = null;
    say(routeNote ?? `bereit · ${current} · ${pins.length} Haltestellen`);
  } catch (err) {
    if ((err as Error)?.name === "AbortError") return;
    say(`Haltestellen nicht geladen: ${(err as Error).message}`, true);
  }
}

/*
  --- Fahrt-Linie --------------------------------------------------------

  Aufbau wie in der App (zwei uebereinanderliegende Linien):
    route-outline  breite weisse Umrandung, liegt unter der Farbe
    route-line     die farbige Linie je Gattung, Fussweg gestrichelt

  Die Umrandung ist kein Luxus: auf dem dunklen Stil verschwindet das dunkle
  Zug-Blau sonst im Untergrund. Die App macht es aus demselben Grund.

  Kein eigenes Pane-System wie bei Leaflet — MapLibre zeichnet in
  Layer-Reihenfolge. Die Route kommt NACH den Haltestellen-Punkten dazu, liegt
  also darueber; das ist hier gewollt, weil sie die Hauptinformation traegt.
*/
const ROUTE_SOURCE = "route";
const ENDPOINT_SOURCE = "route-endpoints";
const TRIP_STOP_SOURCE = "trip-stops";

function addRouteLayers() {
  if (!map.getSource(ROUTE_SOURCE)) {
    map.addSource(ROUTE_SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
  }

  if (!map.getSource(ENDPOINT_SOURCE)) {
    map.addSource(ENDPOINT_SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
  }

  const colors = legColors(false);

  if (!map.getLayer("route-outline")) {
    map.addLayer({
      id: "route-outline",
      type: "line",
      source: ROUTE_SOURCE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": LEG_OUTLINE_COLOR,
        "line-width": ["interpolate", ["linear"], ["zoom"], 9, 3, 12, 4.2, 14, 6.4, 17, 9],
        "line-opacity": 0.9,
      },
    });
  }

  /*
    Reihenfolge: route-outline liegt unter route-line, beide ueber den
    Haltestellen. MapLibre zeichnet in Layer-Reihenfolge — nach jedem
    Stilwechsel muessen beide wieder nach oben.
  */
  if (!map.getLayer("route-line")) {
    map.addLayer({
      id: "route-line",
      type: "line",
      source: ROUTE_SOURCE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": [
          "match",
          ["get", "kind"],
          "train", colors.train,
          "bus", colors.bus,
          "cableway", colors.cableway,
          "replacement", colors.replacement,
          "walk", colors.walk,
          colors.bus,
        ],
        /*
          Duenner als in der App (dort 5/8): auf Uebersichtszoom deckte die
          Linie sonst halbe Talbreiten zu. Werte aus dem Screenshot bei z10.5
          nachjustiert.
        */
        "line-width": ["interpolate", ["linear"], ["zoom"], 9, 1.6, 12, 2.4, 14, 4, 17, 6],
        "line-opacity": 0.9,
        /*
          Fussweg gestrichelt: man sieht sofort, dass dieser Teil zu Fuss geht.
          Duenne Striche mit grossem Abstand, damit es bei Zoom 14 noch nach
          Fussweg aussieht und nicht wie eine kaputte Linie.
        */
        "line-dasharray": [
          "case",
          ["==", ["get", "kind"], "walk"],
          ["literal", [1, 4]],
          ["literal", [1, 0]],
        ],
      },
    });
  }
}

/** Heutiges Datum als ``YYYYMMDD`` (EFA-Format, lokale Zeit). */
function todayForEfa(): string {
  const d = new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
}

/** Uhrzeit als ``HHMM`` (EFA-Format). */
function nowForEfa(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * Verbindung von A nach B holen (XML_TRIP_REQUEST2).
 *
 * Nur fuer die Vorschau: die App bekommt ihre Verbindung ueber ihre eigene
 * API. Hier reicht eine Anfrage, um die Linien-Ebene mit echten Daten zu
 * pruefen — mit denselben Pflichtparametern wie in der App
 * (`includedMeans=checkbox` plus mindestens ein `inclMOT_*`, sonst liefert
 * EFA null Verbindungen).
 *
 * Datum und Uhrzeit kommen aus der laufenden Zeit, nicht aus einer festen
 * Zeile: mit hartkodiertem `itdDate=20261029` liefert der Server ab dem
 * Folgetag nichts mehr, und die Vorschau sähe „kaputt“ aus, obwohl nur das
 * Datum veraltet ist. `itdDate=0&itdTime=0` (laut Doku „jetzt“) hat im Test
 * still nichts geliefert — deshalb explizit das echte Datum.
 */
async function fetchTrip(originId: string, destinationId: string) {
  const url = new URL("https://efa.sta.bz.it/web/XML_TRIP_REQUEST2");
  const params: Record<string, string> = {
    language: "de",
    sessionID: "0",
    requestID: "0",
    useRealtime: "1",
    coordOutputFormat: "WGS84[DD.ddddd]",
    locationServerActive: "1",
    lineRestriction: "401",
    maxChanges: "9",
    routeType: "leasttime",
    type_origin: "stop",
    name_origin: originId,
    nameState_origin: "identified",
    type_destination: "stop",
    name_destination: destinationId,
    nameState_destination: "identified",
    itdDate: todayForEfa(),
    itdTime: nowForEfa(),
    itdTripDateTimeDepArr: "dep",
    calcNumberOfTrips: "1",
    includedMeans: "checkbox",
    inclMOT_ZUG: "true",
    inclMOT_BUS: "true",
    inclMOT_8: "true",
    outputFormat: "JSON",
    outputEncoding: "UTF-8",
  };
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

  const res = await fetch(url);
  if (!res.ok) throw new Error(`EFA ${res.status}`);
  const body = (await res.json()) as { trips?: unknown };
  /*
    EFA liefert `trips` je nach Antwort als Objekt `{trip: [...]}` ODER als
    nackte Liste — gemessen: bei dieser Anfrage ein Objekt. Beides abfangen,
    sonst kommt immer null zurueck.
  */
  /*
    EFA-Formen, alle schon gesehen:
      trips = { trip: {...} }   (eine Verbindung, gemessen bei dieser Anfrage)
      trips = { trip: [{...}] } (mehrere)
      trips = [{...}]           (aeltere Variante)
    Deshalb alle drei behandeln, statt sich auf eine zu verlassen.
  */
  const raw = body?.trips as { trip?: unknown } | unknown[] | undefined;
  const inner = Array.isArray(raw) ? raw : (raw as { trip?: unknown } | undefined)?.trip;
  const list = Array.isArray(inner) ? inner : inner ? [inner] : [];
  return list[0] ?? null;
}

/**
 * Halte entlang der Verbindung — dieselbe Regel wie in der App
 * (`stopFeaturesOf`), damit Vorschau und Karte nicht auseinanderlaufen.
 */
function addTripStopLayer() {
  if (!map.getSource(TRIP_STOP_SOURCE)) {
    map.addSource(TRIP_STOP_SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
  }
  if (map.getLayer("route-stops")) return;
  map.addLayer(
    {
      id: "route-stops",
      type: "circle",
      source: TRIP_STOP_SOURCE,
      minzoom: 11,
      filter: ["==", ["get", "role"], "stop"],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2.5, 15, 4],
        "circle-color": LIGHT.pinSurface,
        "circle-stroke-color": LIGHT.pinStroke,
        "circle-stroke-width": 1.6,
      },
    },
    "route-endpoints",
  );
}

function addEndpointLayer() {
  const colors = legColors(false);
  if (!map.getSource(ENDPOINT_SOURCE)) {
    map.addSource(ENDPOINT_SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
  }
  if (map.getLayer("route-endpoints")) return;
  map.addLayer({
    id: "route-endpoints",
    type: "circle",
    source: ENDPOINT_SOURCE,
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 5, 14, 8, 17, 11],
      "circle-color": LIGHT.pinSurface,
      "circle-stroke-color": ["match", ["get", "role"], "start", colors.train, colors.train],
      "circle-stroke-width": 3,
    },
  });
}

/**
 * Route aus EFA-Antwort setzen (Linie, Halte, Start/Ziel).
 *
 * Beim Stilwechsel raeumt `setStyle` die Quellen weg; dann tun die `setData`
 * unten nichts und die Layer entstehen erst mit `add*Layers` neu. Deshalb
 * werden die Halte-Layer hier mit angelegt, nicht nur einmal beim `load`.
 */
export function setRoute(trip: unknown) {
  addRouteLayers();
  addTripStopLayer();
  addEndpointLayer();
  const features = legsToFeatures(trip);
  (map.getSource(ROUTE_SOURCE) as { setData?: (d: unknown) => void } | undefined)?.setData?.({
    type: "FeatureCollection",
    features,
  });
  (map.getSource(ENDPOINT_SOURCE) as { setData?: (d: unknown) => void } | undefined)?.setData?.({
    type: "FeatureCollection",
    features: endpointsOf(features),
  });
  (map.getSource(TRIP_STOP_SOURCE) as { setData?: (d: unknown) => void } | undefined)?.setData?.({
    type: "FeatureCollection",
    features: stopFeaturesOf(trip),
  });

  return features.length;
}

/*
  Demo-Route: Waltherplatz Bozen → Bahnhof Meran. Echte EFA-Haltestellen-IDs;
  ueber die URL laesst sich ein anderes Paar setzen (?from=…&to=…).
  Ohne Parameter bleibt die Vorschau ohne Linie.

  ACHTUNG Reihenfolge: muss NACH `addRouteLayers()` laufen. Beim Modul-Import
  existiert die Quelle noch nicht, `setData` liefe ins Leere — genau dieser
  Fehler hat mich einen Durchlauf gekostet.
*/
async function loadDemoRoute() {
  const fromId = new URLSearchParams(location.search).get("from");
  const toId = new URLSearchParams(location.search).get("to");
  if (!fromId || !toId) return;
  try {
    const trip = await fetchTrip(fromId, toId);
    if (!trip) {
      say("keine Verbindung fuer from/to", true);
      return;
    }
    const n = setRoute(trip);
    routeNote = `bereit · ${current} · Route mit ${n} Etappen`;
    say(routeNote);
  } catch (err) {
    say(`Route nicht geladen: ${(err as Error).message}`, true);
  }
}

map.on("moveend", () => {
  if (!map.getSource(PIN_SOURCE)) return;
  void loadPins();
});

import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import { styleFor, type MapLang } from "../styles";
import type { Layer } from "../mapLayer";
import { addStopLayers, paletteFor, stopsSourceSpec } from "../stopsLayers";
import { DARK } from "../styles/palette.generated";
import { legColors, LEG_OUTLINE_COLOR } from "../styles/preview/route";
import {
  SOURCE_ACTIVE,
  SOURCE_ENDPOINTS,
  SOURCE_GEOFENCE,
  SOURCE_PLATFORMS,
  SOURCE_ROUTE,
  SOURCE_STOPS,
  SOURCE_TRIP_RUN,
  SOURCE_TRIP_STOPS,
} from "./sources";
import {
  VEHICLES_CLUSTER_LABEL_LAYER,
  VEHICLES_CLUSTER_LAYER,
  VEHICLES_DOT_LAYER,
  VEHICLES_HALO_LAYER,
  VEHICLES_LABEL_LAYER,
} from "../vehiclesLayers";

/**
 * Farbpalette zur aktuellen Karte.
 *
 * `legColors(false)`/`LIGHT.*` galten ueberall — damit trug die dunkle Karte
 * die hellen Linien- und Punkt-Farben (gemeldet 30.10.). Die Palette folgt
 * jetzt dem Stil: `contrast` ist der dunkle Satz, `standard` der helle,
 * `satellit` der helle (das Luftbild ist hell, heller Text braucht den
 * dunklen Halo aus LIGHT).
 */
export function addLayers(map: ml.Map, palette: ReturnType<typeof paletteFor>) {
  /*
    Quellen MIT anlegen, nicht nur Layer.

    Bis 12.11. lagen die `addSource`-Aufrufe allein im `load`-Handler. Nach
    einem `setStyle` raeumt MapLibre saemtliche Quellen weg — und `load` feuert
    danach nie wieder. Der Wiederaufbau scheiterte dann still an der fehlenden
    Quelle: Karte gewechselt, Haltestellen weg (gemeldet 12.11.). Hier ist der
    Aufbau idempotent, und beide Wege (erster Start, Stilwechsel) laufen durch
    dieselbe Funktion.
  */
  const quellen: Array<[string, ml.SourceSpecification | ReturnType<typeof stopsSourceSpec>]> = [
    [SOURCE_STOPS, stopsSourceSpec()],
    [SOURCE_ROUTE, { type: "geojson", data: { type: "FeatureCollection", features: [] } }],
    [SOURCE_ENDPOINTS, { type: "geojson", data: { type: "FeatureCollection", features: [] } }],
    [SOURCE_TRIP_STOPS, { type: "geojson", data: { type: "FeatureCollection", features: [] } }],
    [SOURCE_ACTIVE, { type: "geojson", data: { type: "FeatureCollection", features: [] } }],
    [SOURCE_PLATFORMS, { type: "geojson", data: { type: "FeatureCollection", features: [] } }],
    [SOURCE_TRIP_RUN, { type: "geojson", data: { type: "FeatureCollection", features: [] } }],
    [SOURCE_GEOFENCE, { type: "geojson", data: { type: "FeatureCollection", features: [] } }],
  ];
  for (const [id, spec] of quellen) {
    if (!map.getSource(id)) map.addSource(id, spec);
  }

  /*
    Haltestellen-Cluster, Punkte und Beschriftung kommen aus `stopsLayers` —
    dieselben Layer, die auch die Kartenvorschau auf der Landing Page zeichnet.
  */
  addStopLayers(map, palette);

  // Route: weisse Umrandung, dann die farbige Linie je Gattung.
  const colors = legColors(palette === DARK);
  if (!map.getLayer("route-outline")) {
    map.addLayer({
      id: "route-outline",
      type: "line",
      source: SOURCE_ROUTE,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": LEG_OUTLINE_COLOR,
        "line-width": ["interpolate", ["linear"], ["zoom"], 9, 4.4, 12, 6, 14, 8.6, 17, 12],
        "line-opacity": 0.9,
      },
    });
    map.addLayer({
      id: "route-line",
      type: "line",
      source: SOURCE_ROUTE,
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
        "line-width": ["interpolate", ["linear"], ["zoom"], 9, 2.6, 12, 3.6, 14, 5.8, 17, 8.4],
        "line-opacity": 0.9,
        /*
          Fussweg fast punktiert: kurze Striche, kleine Luecke. Vorher [1, 4]
          — die Striche standen weit auseinander und lasen sich als gestrichelte
          Linie statt als Fussweg. [0.6, 2.2] bleibt bei z14 noch erkennbar
          punktiert und verschmilzt bei z9 nicht zu einer durchgezogenen Linie.
        */
        "line-dasharray": [
          "case",
          ["==", ["get", "kind"], "walk"],
          ["literal", [0.6, 2.2]],
          ["literal", [1, 0]],
        ],
      },
    });
    /*
      Halte entlang der Linie: kleiner Ring, Start/Ziel bleiben gross. Bewusst
      erst ab z11 — bei Stadt-Uebersicht waeren es Punkte ohne Bedeutung.
    */
    /*
      Laufende Fahrt: alle Halte der Sequenz als kleine Punkte (Rollen
      `start`/`ours`/`end`), erst ab z11 — bei Stadt-Uebersicht waeren es
      Punkte ohne Bedeutung. Die Punkte der Verbindung (`role: "stop"`,
      Start/Ziel/Umstieg) stehen in derselben Quelle und bleiben unten.
    */
    map.addLayer({
      id: "route-run-stops",
      type: "circle",
      source: SOURCE_TRIP_STOPS,
      minzoom: 11,
      filter: [
        "all",
        ["in", ["get", "role"], ["literal", ["start", "ours", "end"]]],
        // Start/Ziel der gezeigten Verbindung malt schon `route-endpoints`.
        ["!=", ["get", "connection"], true],
      ],
      paint: {
        "circle-radius": [
          "interpolate", ["linear"], ["zoom"],
          11, ["case", ["==", ["get", "role"], "ours"], 3, 2],
          15, ["case", ["==", ["get", "role"], "ours"], 5, 3.5],
        ],
        /*
          Ziel gefuellt wie in der Perlenkette („hier ist es zu Ende"), Start
          und eigener Halt bleiben heller Kern.

          Warum das noetig war (gemeldet 30.10.): der Endpunkt lag in dieser
          Ebene als heller Punkt mit grauem Ring da — auf der Karte praktisch
          unsichtbar. Die Perlenkette im Detail zeigt denselben Halt gefuellt.
          Die Farbe kommt aus `colors` (Verkehrsmittelpalette des Stils), damit
          sie im Dunkelmodus mitkippt.
        */
        "circle-color": [
          "case",
          ["==", ["get", "role"], "end"],
          colors.train,
          palette.pinSurface,
        ],
        "circle-stroke-color": palette.labelMuted,
        "circle-stroke-width": 1.4,
      },
    });
    /*
      Unsere Haltestelle: offener Ring in der Markenfarbe mit hellem Kern —
      wie im Leaflet-Weg. Der Ring liegt auf dem letzten Punkt der Fahrt, damit
      er auch ohne Verbindung zeigt, wo das Fahrzeug steht.
    */
    map.addLayer({
      id: "route-ours",
      type: "circle",
      source: SOURCE_TRIP_STOPS,
      filter: ["==", ["get", "role"], "ours"],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 5, 15, 8],
        "circle-color": palette.pinSurface,
        "circle-stroke-color": colors.train,
        "circle-stroke-width": 3,
      },
    });
    map.addLayer({
      id: "route-stops",
      type: "circle",
      source: SOURCE_TRIP_STOPS,
      minzoom: 11,
      filter: ["==", ["get", "role"], "stop"],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2.5, 15, 4],
        "circle-color": palette.pinSurface,
        "circle-stroke-color": colors.bus,
        "circle-stroke-width": 1.6,
      },
    });
    /*
      Start und Ziel wie die Perlenkette in den Verbindungsdetails:

        Start  offener Ring — Brand-Rand, heller Kern („hier geht es los“)
        Ziel   gefuellter Punkt in der Markenfarbe („hier ist es zu Ende“)

      Vorher waren beide ein heller Kern mit Brand-Rand und unterschieden
      sich nur in der Groesse. Das las sich als „zwei aehnliche Punkte“,
      nicht als Anfang und Ende. Leaflet zeichnet dieselbe Aufteilung
      (`fillColor: isEnd ? brand : surface`), die Perlenkette im Detail
      ebenso.

      Der helle Ring aussen (`circle-stroke-color: pinStroke`) ist der Halo
      gegen den Untergrund — in der Perlenkette `ring-2 ring-[--surface]`.
      MapLibre kennt nur einen stroke, deshalb uebernimmt er hier den Halo;
      der Brand-Rand liegt als zweiter, innerer Layer darueber.
    */
    map.addLayer({
      id: "route-endpoints",
      type: "circle",
      source: SOURCE_ENDPOINTS,
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 5.5, 14, 8.5, 17, 11],
        "circle-color": [
          "case",
          ["==", ["get", "role"], "end"],
          palette.stop,
          palette.pinSurface,
        ],
        "circle-stroke-color": palette.pinStroke,
        "circle-stroke-width": 2.5,
      },
    });
    /*
      Brand-Rand NUR am Start — als eigener Layer ohne Fuellung, einen
      Hauch kleiner, damit er als Ring auf dem hellen Kern sitzt und nicht
      daneben. Ohne ihn waere der Start ein blosses Loch.
    */
    map.addLayer({
      id: "route-endpoints-ring",
      type: "circle",
      source: SOURCE_ENDPOINTS,
      filter: ["==", ["get", "role"], "start"],
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 5.5, 14, 8.5, 17, 11],
        "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-color": palette.stop,
        "circle-stroke-width": 3,
      },
    });
  }

  /*
    Steige einer Haltestelle: duenne punktierte Linie von der Haltestelle zum
    Steig, dort eine Kugel in der Gattungsfarbe. Ab z15 (vorher 16) — der
    Fokus zieht die Haltestelle auf genau diese Stufe, und die Steige waren
    dann einen Zoomschritt zu spaet da (gemeldet 30.10.).

    Die Linie kommt aus der Quelle (ein LineString je Steig), die Kugel als
    Punkt: so bleibt es bei zwei Layern statt einem Marker je Steig.
  */
  if (!map.getLayer("platform-link")) {
    map.addLayer({
      id: "platform-link",
      type: "line",
      source: SOURCE_PLATFORMS,
      minzoom: 15,
      filter: ["==", ["geometry-type"], "LineString"],
      paint: {
        "line-color": palette.labelMuted,
        "line-width": 1,
        "line-opacity": 0.45,
        "line-dasharray": ["literal", [1, 6]],
      },
    });
    map.addLayer({
      id: "platform-pin",
      type: "circle",
      source: SOURCE_PLATFORMS,
      minzoom: 15,
      filter: ["==", ["geometry-type"], "Point"],
      paint: {
        /*
          Kugel in der Gattungsfarbe. Das Kuerzel („C", „1") steht im eigenen
          Symbol-Layer darueber (siehe `platform-label`), nicht in der Kugel —
          MapLibre kann in einen Kreis keinen Text setzen.
        */
        "circle-radius": ["case", ["get", "named"], 9, 4],
        "circle-color": [
          "match",
          ["get", "kind"],
          "train", colors.train,
          "bus", colors.bus,
          "cableway", colors.cableway,
          "walk", colors.walk,
          palette.labelMuted,
        ],
        "circle-stroke-color": palette.pinStroke,
        "circle-stroke-width": 1.5,
      },
    });

    /*
      Steig-Kuerzel („C", „1") mittig in der Kugel.

      Vorher fehlte der Text ganz — die Kugeln waren farbige Punkte ohne
      Bedeutung, und beim Anfahren einer Haltestelle im Abfahrtsmodus konnte
      man den Steig aus der Abfahrtsliste nicht zuordnen (gemeldet 30.10.).

      `text-allow-overlap` ist ABSICHT: die Steige eines Bahnhofs stehen dicht,
      und mit Kollisionspruefung wuerde die Haelfte der Kuerzel verschwinden —
      genau die will man aber lesen. Die Kugel selbst ist klein genug, dass
      sich die Kuerzel nicht ins Gehege kommen.

      Die Schriftfarbe kommt aus der Gattungsfarbe der Kugel: `--surface`
      (hell im hellen, dunkel im dunklen Satz) liest sich auf allen drei
      Linienfarben.
    */
    map.addLayer({
      id: "platform-label",
      type: "symbol",
      source: SOURCE_PLATFORMS,
      minzoom: 15,
      filter: [
        "all",
        ["==", ["geometry-type"], "Point"],
        ["==", ["get", "named"], true],
      ],
      layout: {
        "text-field": ["get", "label"],
        "text-font": ["Noto Sans Regular"],
        "text-size": 10,
        "text-allow-overlap": true,
        "text-ignore-placement": true,
        "text-anchor": "center",
      },
      paint: {
        "text-color": palette.pinStroke,
        "text-halo-width": 0,
      },
    });
  }

  /*
    Fahrspur einer laufenden Fahrt: der echte Weg des Fahrzeugs, in zwei
    Teilen — gefahren (gedaempft) und noch vor uns (Markenfarbe). Der
    Schnittpunkt kommt aus der Quelle (`phase`, siehe Hook `useMapTripRun`).

    Durchgezogen statt gestrichelt: das Strichmuster war eine Spur, die
    niemand als Fahrtlas liest; die Farbe und der Punkt an unserer Haltestelle
    tragen die Aussage. Bewusst ohne Halte-Beschriftung — die Halte stehen in
    `route-run-stops`.
  */
  if (!map.getLayer("trip-run")) {
    map.addLayer({
      id: "trip-run",
      type: "line",
      source: SOURCE_TRIP_RUN,
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": [
          "case",
          ["==", ["get", "phase"], "past"],
          palette.labelMuted,
          colors.train,
        ],
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2.5, 15, 5],
        "line-opacity": ["case", ["==", ["get", "phase"], "past"], 0.45, 0.85],
      },
    });
  }

  /*
    Aktive Punkte (Start, Ziel, Zwischenziel, getippter Kartenpunkt): eigener
    Ring in der Markenfarbe, heller Kern — wie `stop-dot--active` in der
    Leaflet-Fassung (14 px Punkt, 3 px Brand-Rand). Eigener Layer, damit der
    `moveend`-Refresh der Haltestellen ihn nicht ueberschreibt.
  */
  if (!map.getLayer("active-point")) {
    map.addLayer({
      id: "active-point",
      type: "circle",
      source: SOURCE_ACTIVE,
      paint: {
        "circle-radius": 6,
        "circle-color": palette.pinSurface,
        "circle-stroke-color": palette.stop,
        "circle-stroke-width": 3,
      },
    });
  }

  /*
    Fangbereich (Geofence) des Fahrtbegleiters: ein in Metern gezeichneter
    Kreis aus `geofence.ts`. Zwei Linien-Layer teilen sich die Quelle:

      - `geofence-line`: gestrichelt und ruhig, solange man AUSSERHALB ist.
      - `geofence-inside`: durchgezogen und gruen, sobald die eigene Position
        im Fangradius liegt (`active`).

    Kein Glow und keine Fuellung mehr (Wunsch 20.12.): nur der Kreis selbst soll
    zu sehen sein. Layer undurchsichtig schalten, statt die Linienfarbe zu
    wechseln — die Strichart (dashed vs. solid) laesst sich nicht datengetrieben
    umschalten, ohne beide Varianten zu zeichnen.
  */
  const geofenceActive: ml.ExpressionSpecification = [
    "boolean",
    ["get", "active"],
    false,
  ];
  const nurDraussen: ml.ExpressionSpecification = [
    "case",
    geofenceActive,
    0,
    0.95,
  ];
  const nurDrinnen: ml.ExpressionSpecification = [
    "case",
    geofenceActive,
    0.95,
    0,
  ];
  if (!map.getLayer("geofence-line")) {
    map.addLayer({
      id: "geofence-line",
      type: "line",
      source: SOURCE_GEOFENCE,
      layout: { "line-join": "round", "line-cap": "butt" },
      paint: {
        "line-color": palette.geofence,
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2, 16, 3.5],
        "line-opacity": nurDraussen,
        "line-dasharray": ["literal", [2, 1.5]],
      },
    });
  }
  if (!map.getLayer("geofence-inside")) {
    map.addLayer({
      id: "geofence-inside",
      type: "line",
      source: SOURCE_GEOFENCE,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": palette.geofenceActive,
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2.5, 16, 4],
        "line-opacity": nurDrinnen,
      },
    });
  }
}

/**
 * App-Layer ueber die Basemap legen.
 *
 * Die Basemap — Flaechen, Strassen UND Ortsnamen — bleibt unveraendert unten.
 * Haltestellen, Routen und Beschriftungen liegen darueber (Wunsch 30.10.).
 *
 * Frueher war der erste Ortsnamen-Layer der Anker, damit die App-Layer
 * darunter blieben; das war eine Sonderbehandlung der Basemap, die niemand
 * wollte. `moveLayer(id)` ohne Ziel haengt einen Layer ans Ende des Stapels.
 */
export function settleAppLayers(map: ml.Map): void {
  /*
    Stapelreihenfolge der App-Layer, von UNTEN nach OBEN:

      Basemap (inkl. Ortsnamen — unveraendert, wie der Stil sie mitbringt)
        Haltestellen (Cluster + Punkte)
        Linienverlaeufe der Verbindung
        Standard-Kartenpunkt (getippter Punkt, Start/Ziel, Fahrtspur)
        Haltestellen-Beschriftung
        Steige

    Die Ortsnamen der Basemap werden NICHT mehr als Anker benutzt (Wunsch
    30.10.). Vorher lagen die App-Layer absichtlich unter den Ortsnamen —
    dadurch wurde die Basemap gesondert behandelt, obwohl sie einfach unten
    bleiben soll. Jetzt liegen Haltestellen und Route ueber allem, was die
    Basemap mitbringt.

    Praktisch heisst das: `moveLayer(id)` OHNE Ziel setzt einen Layer an das
    Ende des Stapels, also ganz nach oben. Die Liste steht deshalb von UNTEN
    nach OBEN und wird in dieser Reihenfolge verschoben — jeder Aufruf schiebt
    den Layer ueber alle bisherigen.

    Der eigene Standort ist ein HTML-Marker und liegt in einem eigenen
    DOM-Container ueber der Leinwand; er ist von dieser Liste unabhaengig und
    immer oben.
  */
  const UNTEN_NACH_OBEN = [
    /*
      Steige zuerst: sie gehoeren zur Haltestelle und sollen UNTER dem
      Haltestellen-Punkt liegen (Wunsch 30.10.), damit der Punkt die Kugel
      ueberdeckt statt umgekehrt.
    */
    "platform-link",
    "platform-pin",
    "platform-label",
    "stops-cluster",
    "stops-point",
    /* Fangbereich unter die Route und die Haltestellen-Beschriftung. */
    "geofence-line",
    "geofence-inside",
    "route-outline",
    "route-line",
    "route-endpoints",
    "route-endpoints-ring",
    "route-ours",
    "route-run-stops",
    "trip-run",
    "active-point",
    /*
      Die Halte der gezeigten Verbindung ganz nach oben (Wunsch 30.10.): sie
      sind das, was man auf der Route anklicken und lesen will, und sollen
      nicht unter Fahrspur oder Kartenpunkt verschwinden.
    */
    "route-stops",
    "stops-label",
    /*
      Fahrzeuge ganz nach oben: Busse und Zuege sollen nicht unter der
      Verbindungslinie liegen (gemeldet 18.12.). Die Layer entstehen erst mit
      dem Fahrzeug-Schalter — fehlende IDs werden uebersprungen.
    */
    VEHICLES_HALO_LAYER,
    VEHICLES_DOT_LAYER,
    VEHICLES_LABEL_LAYER,
    VEHICLES_CLUSTER_LAYER,
    VEHICLES_CLUSTER_LABEL_LAYER,
  ];

  for (const id of UNTEN_NACH_OBEN) {
    if (!map.getLayer(id)) continue;
    // Ohne Ziel: an das Ende des Stapels, also nach oben.
    map.moveLayer(id);
  }
}

/**
 * Stil bei Aenderung von `layer` oder `lang` nachziehen (Aufbau siehe Karte).
 *
 * `setStyle` raeumt ALLE Quellen und Layer weg. Deshalb danach alles neu
 * aufbauen und die aktuellen Daten erneut setzen — sonst ist die Karte nach
 * einem Stilwechsel leer.
 *
 * Wichtig: NICHT auf `idle` lauschen. Das stand hier kurz drin und baute bei
 * JEDEM `idle` neu auf — `onStyled` schreibt Daten, das loest ein Neuzeichnen
 * aus, das wieder `idle` feuert, und die Karte flackerte endlos (gemessen
 * 28.11.: 39 Render in 5 s). Ein Vergleich der Style-Objekte half nicht:
 * `map.getStyle()` liefert jedes Mal eine neue Kopie. `style.load` allein
 * reicht — es feuert genau einmal je `setStyle`, und der Aufbau beim
 * Erststart kommt aus dem `onLoad`-Handler der Karte.
 */
export function useMapStyleSwitch(
  map: ml.Map | null,
  layer: Layer,
  lang: MapLang,
  onStyled: (map: ml.Map) => void,
): void {
  /**
   * Zuletzt angewandter Stil. Der erste Lauf trifft die Karte so an, wie sie
   * gebaut wurde — ein zweites `setStyle` wuerde nur einen unnoetigen
   * Ladevorgang starten. Erst eine echte Aenderung schaltet um.
   */
  const applied = useRef<{ layer: Layer; lang: MapLang } | null>(null);

  useEffect(() => {
    if (!map) return;

    const previous = applied.current;
    applied.current = { layer, lang };
    const wechselt =
      previous !== null && (previous.layer !== layer || previous.lang !== lang);
    // Der Erstaufbau baut ueber `onLoad` auf; hier nur echte Wechsel.
    if (!wechselt) return;

    /*
      `style.load` feuert, sobald der neue Stil steht — genau einmal je
      `setStyle`. Der Listener wird VOR `setStyle` registriert; `style.load`
      kommt asynchron, kann also nicht verpasst werden (auch wenn
      `isStyleLoaded()` in dem Moment noch false meldet, siehe MapLibre 6).
    */
    const onStyleLoad = () => onStyled(map);
    map.on("style.load", onStyleLoad);

    /*
      NICHT auf `isStyleLoaded()`/`load` warten. `load` feuert nur beim ersten
      Aufbau; war der Stil beim Umschalten gerade im Laden, blieb der Wechsel
      sonst liegen (Regression vom 28.11.: Theme und Satellit schalteten die
      Karte nicht mehr). `setStyle` bricht einen laufenden Ladevorgang ab und
      laedt den neuen Stil.
    */
    map.setStyle(styleFor(layer, lang));

    return () => {
      map.off("style.load", onStyleLoad);
    };
    // onStyled haengt an layer/lang; ein eigener Eintrag wuerde bei jedem
    // Render neu setzen, ohne dass sich der Stil aendert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, layer, lang]);
}

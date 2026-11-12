"use client";

import { useEffect, useRef } from "react";
import { useT, useLocale } from "@/i18n/provider";
import * as ml from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { styleFor } from "./styles";
import { DARK } from "./styles/palette.generated";
import {
  legColors,
  legsToFeatures,
  stopFeaturesOf,
  endpointsOf,
  LEG_OUTLINE_COLOR,
} from "./styles/preview/route";
import { parseCoords } from "@/lib/coords";
import { nearestPathIndex } from "./libreCamera";
import {
  boxOf,
  connectionPoints,
  fitRoute,
  legPoints,
  shouldRefitOnInsets,
  type CameraInsets,
  ROUTE_MAX_ZOOM,
  LEG_MAX_ZOOM,
} from "./libreCamera";
import { mountPopup, stopAtPoint, type PopupHandle } from "./librePopup";
import { fitPadding } from "./fitPadding";
/** Ziel, das ins sichtbare Feld gerückt werden soll. */
interface CenterOn {
  lat: number;
  lon: number;
  /** Ohne Angabe bleibt der Zoom. */
  zoom?: number;
}
import { movedTooFar, type LongPressState } from "./longPress";
import { platformsToGeoJson } from "./librePlatforms";
import { loadPlatforms } from "./librePlatforms";
import { parsePathToGeoJson } from "./styles/preview/route";
import { runStopFeatures, stopCoordsFromRun } from "./runStops";
import { loadStopsInBounds } from "./useMapStops";
import { PAN_DEBOUNCE_MS, STOPS_ZOOM } from "./mapLayer";
import { BoundsCache, boundsKey } from "./boundsCache";
import { addStopLayers, paletteFor, stopsSourceSpec } from "./stopsLayers";
import type { MapHit } from "./mapHit";
import { motKind } from "@/components/ui/mot";
import { SHEET_MOTION_MS } from "@/lib/sheetGeometry";
import type { Connection } from "@/domain/connection";
import type { TripRun } from "@/domain/departure";
import type { MapStop } from "./toMapStops";
import type { Layer } from "./mapLayer";
import type { MapLang } from "./styles";

/**
 * Karte der App — MapLibre ist die einzige Engine (siehe `MapView.tsx`).
 *
 * Stile (Protomaps, Palette aus tokens.css), Haltestellen als Cluster nach
 * Gattung gefaerbt, Verbindung als Linie je Etappe, Halte Start/Ziel und
 * Umstiege ab z11, eigener Standort, Haltestellen-Popup (`StopPopupCard`),
 * Steiganzeige, Hervorhebung im Abfahrtsmodus, Fahrspur einer laufenden Fahrt
 * und Einpassen mit Insets (`libreCamera`, `fitPadding`).
 *
 * Die Zwischenhalte je Etappe fuehren in den App-Daten keine Koordinaten —
 * deshalb stehen sie nur als Linie auf der Karte.
 */

export interface MapViewProps {
  /** Haltestellen im aktuellen Ausschnitt (bereits normalisiert). */
  activeStops: MapStop[];
  /** Diese IDs sind Teil der aktiven Suche und werden hervorgehoben. */
  activeIds?: Array<string | null | undefined>;
  /** Zu zeichnende Verbindung. */
  connection?: Connection | null;
  /** Kartenstil. */
  layer?: Layer;
  /** Klick auf die freie Karte. */
  onMapClick?: (point: { lat: number; lon: number }) => void;
  /** Haltestelle angetippt (mobil: Maske zu, wie bei einem Kartenklick). */
  onStopClick?: () => void;
  /**
   * Karte ist abgesenkt (Suche laeuft / Abfahrten gezeigt). Wird hier nicht
   * gebraucht: die Absenkung ist eine Bewegung, die `fitRoute` und die Insets
   * schon abbilden. Der Prop bleibt in der Signatur, weil der Aufrufer ihn
   * setzt und `MapView`-Props deckungsgleich mit dem Aufruf bleiben sollen.
   */
  sucheLaeuft?: boolean;
  /** Tipp auf den eigenen Standort-Punkt: als Start uebernehmen. */
  onUserLocationPick?: () => void;
  /** Zustand des Blattes — `detail` heisst: die Route wird gezeigt. */
  sheetState?: "list" | "detail" | null;
  /** Aus dem Popup: Haltestelle als Start oder Ziel uebernehmen. */
  onSetStop?: (kind: "start" | "target", stop: MapStop) => void;
  /** Eigener Standort als "lon,lat". */
  userLocation?: string | null;
  /**
   * Punkt, auf den die Karte schaut, wenn keine Verbindung gezeichnet wird
   * (Abfahrtsmodus: Start Haltestelle oder eigener Standort), "lon,lat".
   */
  focusPoint?: string | null;
  /**
   * Karte gemeldet: Mittelpunkt und Zoom nach jeder Bewegung.
   *
   * Fuer Pruefungen („zoomt es wirklich hin?") und fuer Aufrufer, die den
   * echten Zustand brauchen statt der Absicht. Optional.
   */
  onCameraChange?: (camera: { lat: number; lon: number; zoom: number }) => void;
  /**
   * Ein Klick auf die Karte: was die Karte getroffen hat (Halt, Cluster oder
   * nichts). Siehe `mapHit.ts` — fuer Aufrufer, die den Treffer brauchen, ohne
   * im WebGL-Bild raten zu muessen.
   */
  onPointClick?: (hit: MapHit) => void;
  /**
   * Fertige Kartenhaltestellen nach jeder Lieferung (Ausschnitt, Sprache).
   *
   * Warum hier und nicht ueber eine DOM-Abfrage: MapLibre malt die Punkte in
   * eine WebGL-Flaeche, im DOM gibt es sie nicht. Wer pruefen oder anklicken
   * will (E2E, Tests), braucht die Punkte selbst — und die kennt nur die
   * Karte. Ohne dieses Prop musste jeder Aufrufer dieselbe Rechnung doppeln.
   */
  onStopsChange?: (stops: Array<MapStop & { active: boolean }>) => void;
  /** Ziel-Zoom des Fokus; `null` = Stufe behalten, nur verschieben. */
  focusZoom?: number | null;
  /**
   * Kennzeichen des aktuellen Fokus. Wechselt es, darf erneut zentriert
   * werden — ohne das holt die Karte beim naechsten Prop-Update den alten
   * Punkt zurueck (gleiche Falle wie in der Leaflet-Variante).
   */
  focusToken?: string | null;
  /** Der Fokus wurde gesetzt; der Aufrufer darf ihn vergessen. */
  onFocusDone?: () => void;
  /**
   * Breite, die links von der Suchspalte bzw. dem Detail belegt ist. Wird der
   * Fokus gesetzt, verschiebt sie das Ziel nach rechts in den freien Rest.
   */
  leftInset?: number;
  /** Sprache der Haltestellennamen, aus derselben Locale wie die Oberflaeche. */
  lang?: MapLang;
  /**
   * Haltestelle, deren Steige gezeigt werden, auch ohne offenes Popup
   * (Abfahrtsmodus). Ein angetippter Punkt hat Vorrang.
   */
  platformStop?: MapStop | null;
  /** Haltestelle der gezeigten Abfahrten — wird als offener Ring markiert. */
  tripStopId?: string | null;
  /**
   * Meldet, dass das Haltestellen-Popup geoeffnet wurde — die Fahrzeugschicht
   * schliesst daraufhin ihr Popup. Beide gleichzeitig waeren auf dem Telefon
   * ein Stapel (gemeldet 12.11.).
   */
  onStopPopupOpen?: () => void;
  /** Karte steht (Stil geladen): Aufrufer bekommt das MapLibre-Objekt. */
  onMapReady?: (map: ml.Map) => void;

  /**
   * Fahrzeugschicht — `TimetableApp` gibt hier `VehicleOverlay` herein; es
   * bekommt die Karte über `onMapReady` und lebt darunter.
   */
  vehicleSlot?: React.ReactNode;
  /** Etappe, auf die die Kamera zoomen soll; `null` = ganze Route. */
  focusedLegIndex?: number | null;
  /** Kompletter Fahrzeugverlauf: echte Fahrspur plus Einpassen. */
  tripRun?: TripRun | null;
  /**
   * Drehung der Karte in Grad (0 = Norden oben). Die App haelt den Wert und
   * bietet dafuer einen Knopf "nach Norden ausrichten" an; hier wird er nur
   * angewandt.
   */
  bearing?: number;
  /** Karte wurde gedreht (Geste oder `easeTo`) — der Aufrufer merkt es sich. */
  onBearingChange?: (bearing: number) => void;
  /** Anteil der Kartenhoehe, den das mobile Sheet unten belegt. */
  bottomInset?: number;
  /** Hoehe, die die Suchmaske oben belegt (mobil). */
  topInset?: number;
  className?: string;
}

/**
 * Trefferradius um den Klickpunkt in Pixeln.
 *
 * Finger sind breiter als Mauszeiger; ohne dieses Polster trifft man eine
 * Haltestelle nur mit Glueck. 22 px entspricht grob der halben Fingerbreite
 * und bleibt kleiner als der Abstand zweier benachbarter Punkte bei z16.
 */
const TREFFER_TOLERANZ = 22;

const SOURCE_STOPS = "stops";
/*
  Aktive Punkte (Start, Ziel, Zwischenziel, getippter Kartenpunkt) in einer
  EIGENEN Quelle. In Leaflet lag das im `activePane`, getrennt von den
  geladenen Haltestellen; hier lagen beide in `SOURCE_STOPS`, und jeder
  `moveend`-Refresh (`applyStops(map, next, …)`) ueberschrieb die Quelle
  komplett — der getippte Kartenpunkt verschwand also, sobald die
  Umgebungs-Haltestellen geladen waren.
*/
const SOURCE_ACTIVE = "active-points";
const SOURCE_ROUTE = "route";
const SOURCE_ENDPOINTS = "route-endpoints";
const SOURCE_TRIP_STOPS = "route-stops";
const SOURCE_PLATFORMS = "platforms";
const SOURCE_TRIP_RUN = "trip-run";

/** Radius, den EFA fuer die Haltestellen liefert — hier nicht relevant, die
 *  Punkte kommen fertig vom Aufrufer. */

export function MapView({
  activeStops,
  activeIds = [],
  connection = null,
  layer = "standard",
  onMapClick,
  onStopClick,
  onSetStop,
  userLocation = null,
  focusPoint = null,
  onCameraChange,
  onPointClick,
  onStopsChange,
  focusZoom = null,
  focusToken = null,
  onFocusDone,
  leftInset = 0,
  lang = "de",
  platformStop = null,
  bearing = 0,
  onBearingChange,
  tripStopId = null,
  onStopPopupOpen,
  onMapReady,
  vehicleSlot = null,
  focusedLegIndex = null,
  tripRun = null,
  bottomInset,
  topInset = 0,
  className,
}: MapViewProps) {
  /*
    Sprache kommt aus dem Provider, nicht von Props: `t` braucht der
    Popup-Inhalt (Start/Ziel, Abfahrten), `locale` die Abfahrten-Abfrage.
    Genau wie in der Leaflet-Variante.
  */
  const t = useT();
  const locale = useLocale();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<ml.Map | null>(null);
  /** Offenes Popup samt React-Root — wird vor dem naechsten ersetzt. */
  const popupRef = useRef<PopupHandle | null>(null);

  /**
   * Popup fuer eine Haltestelle oeffnen.
   *
   * Aufbau wie in der Leaflet-Variante: ein fester DOM-Knoten im Popup, darin
   * EIN React-Root. Vor dem Oeffnen wird das alte Popup geschlossen — sonst
   * stapeln sich Blasen und der alte Root bleibt im Speicher.
   *
   * `stopClickRef` schliesst vorher die mobile Suchmaske, damit das Popup
   * nicht darunter liegt.
   */
  const openStopPopup = (map: ml.Map, stop: ReturnType<typeof stopAtPoint>) => {
    if (!stop) return;

    popupRef.current?.close();
    popupRef.current = null;
    stopPopupOpenRef.current?.();

    const el = document.createElement("div");
    el.className = "stop-popup-body";
    const popup = new ml.Popup({
      closeButton: false,
      offset: 14,
      maxWidth: "280px",
      className: "stop-popup",
    })
      .setLngLat([stop.lon, stop.lat])
      .setDOMContent(el)
      .addTo(map);

    const root = mountPopup(el, stop, {
      label: tRef.current,
      locale: localeRef.current,
      onPick: (kind, picked) => {
        setStopRef.current?.(kind, picked);
        popup.remove();
      },
    });

    /*
      Genau ein Root pro Popup. `popup.remove()` feuert kein React-Ereignis —
      deshalb haengt das Abraeumen am `close`-Ereignis von MapLibre, das auch
      beim Ersetzen durch ein neues Popup kommt.
    */
    let closed = false;
    const handle: PopupHandle = {
      close: () => {
        if (closed) return;
        closed = true;
        popup.remove();
        root.unmount();
        if (popupRef.current === handle) popupRef.current = null;
      },
    };
    popup.once("close", () => handle.close());
    popupRef.current = handle;
  };
  /** Callback in einer Ref: die Karte wird einmal gebaut, der Handler darf
   *  sich trotzdem mit jedem Render aendern. */
  const clickRef = useRef(onMapClick);
  clickRef.current = onMapClick;
  const pointClickRef = useRef(onPointClick);
  pointClickRef.current = onPointClick;
  const stopClickRef = useRef(onStopClick);
  stopClickRef.current = onStopClick;
  const setStopRef = useRef(onSetStop);
  setStopRef.current = onSetStop;
  /*
    `t` und `locale` in Refs: der Karten-Klick-Handler wird EINMAL registriert
    und darf nicht am alten Sprachstand hängen.
  */
  const tRef = useRef(t);
  tRef.current = t;
  const localeRef = useRef(locale);
  localeRef.current = locale;
  /** Fokus-Handler und Inset in Refs: die Karte wird einmal gebaut. */
  const onMapReadyRef = useRef(onMapReady);
  onMapReadyRef.current = onMapReady;
  const stopPopupOpenRef = useRef(onStopPopupOpen);
  stopPopupOpenRef.current = onStopPopupOpen;
  const focusDoneRef = useRef(onFocusDone);
  focusDoneRef.current = onFocusDone;
  const leftInsetRef = useRef(leftInset ?? 0);
  leftInsetRef.current = leftInset ?? 0;
  const topInsetRef = useRef(topInset ?? 0);
  topInsetRef.current = topInset ?? 0;
  const bottomInsetRef = useRef<number | undefined>(bottomInset);
  bottomInsetRef.current = bottomInset;

  /*
    Zentrieren für Aufrufer ausserhalb (Fahrzeugschicht): dieselbe Rechnung
    wie beim Antippen einer Haltestelle, mit Suchspalte links und Blatt unten.
    Auf der Karte als Feld, weil `__map` ohnehin das Debug-Handle ist — so
    braucht die Fahrzeugschicht keinen zweiten Kanal.

    Steht NACH den Inset-Refs: der Getter liest sie beim Aufruf, vorher waeren
    sie in der „temporal dead zone" (Absturz beim Aufbau der Karte).
  */
  const centerOnRef = useRef<(target: CenterOn) => void>(() => {});
  centerOnRef.current = ({ lat, lon, zoom }) => {
    const map = mapRef.current;
    if (!map) return;
    /*
      DIESELBE Rechnung wie beim Antippen einer Haltestelle weiter unten:
      `boxOf` liefert die Karte mit den Rändern, `fitPadding` verschiebt das
      Ziel ins Feld rechts der Suchspalte und über das Blatt. Eine eigene
      Rechnung lief daneben (Fahrzeug halb hinter dem Sheet, gemeldet 12.11.).
    */
    const pad = fitPadding(boxOf(map), {
      left: leftInsetRef.current,
      top: topInsetRef.current,
      bottom: bottomInsetRef.current,
    });
    const box = boxOf(map);
    map.easeTo({
      center: [lon, lat],
      zoom: zoom ?? map.getZoom(),
      duration: 350,
      padding: {
        left: pad.topLeft[0] - 8,
        right: pad.bottomRight[0] - 8,
        top: pad.topLeft[1],
        bottom: Math.max(0, box.height - pad.strip.bottom),
      },
    });
  };
  /** Insets, auf die zuletzt wirklich eingepasst wurde (Vergleichsbasis). */
  const lastFitInsetsRef = useRef<CameraInsets | null>(null);
  /** Welche Verbindung/Etappe zuletzt eingepasst wurde (siehe Routen-Effekt). */
  const lastFitSubjectRef = useRef<string | null>(null);
  /** Zuletzt angewandter Fokus — ein Prop-Update darf ihn nicht wiederholen. */
  const lastFocusRef = useRef<string | null>(null);
  /** Laufende Haltestellen-Anfrage: nur die letzte Antwort darf zeichnen. */
  const stopsRunRef = useRef(0);
  const stopsTimerRef = useRef<number | undefined>(undefined);
  /*
    Zuletzt geladene Ausschnitte. Ohne ihn war jedes Zurueckwischen ein neuer
    EFA-Aufruf (2–4 s), und solange der lief, stand die Quelle leer — die
    Haltestellen „verschwanden" beim Verschieben (gemeldet 30.10.).
  */
  const stopsCacheRef = useRef<BoundsCache | null>(null);
  if (stopsCacheRef.current === null) stopsCacheRef.current = new BoundsCache();
  /**
   * Zuletzt gezeichnete Haltestellen — nach aussen gemeldet, weil MapLibre sie
   * in WebGL malt und im DOM niemand sie abfragen kann (siehe `onStopsChange`).
   */
  const stopsOutRef = useRef(onStopsChange);
  stopsOutRef.current = onStopsChange;
  const stopsDrawnRef = useRef<MapStop[]>([]);
  const activeIdsRef = useRef(activeIds);
  activeIdsRef.current = activeIds;
  /*
    Letzter Stand fuer den Nachsetz-Effekt beim Stilwechsel: der laeuft in
    `[]` und darf nicht die Werte vom allerersten Render sehen (dort ist noch
    keine Verbindung da), sondern die aktuellen.
  */
  const activeStopsRef = useRef(activeStops);
  activeStopsRef.current = activeStops;
  /** Eigener Standort als HTML-Marker (siehe applyMe). */
  const meMarkerRef = useRef<ml.Marker | null>(null);
  const bearingChangeRef = useRef(onBearingChange);
  bearingChangeRef.current = onBearingChange;
  const connectionRef = useRef(connection);
  connectionRef.current = connection;
  const userLocationRef = useRef(userLocation);
  userLocationRef.current = userLocation;
  /** Sprache der Haltestellennamen (EFA liefert uebersetzt). */
  const langRef = useRef<MapLang>(lang);
  langRef.current = lang;
  /*
    Laufende Fahrt (Abfahrtsmodus): Sequenz mit Koordinaten, unsere Haltestelle
    als ID und Position. In Refs, weil der Nachsetz-Effekt nach einem
    Stilwechsel den AKTUELLEN Stand braucht, nicht den vom ersten Render.
  */
  const tripRunRef = useRef<TripRun | null>(tripRun);
  tripRunRef.current = tripRun;
  const tripStopIdRef = useRef<string | null>(tripStopId);
  tripStopIdRef.current = tripStopId;
  /** Koordinate unserer Abfahrt, falls die Abfahrtsliste keine ID mitgibt. */
  /** Hat `applyRunStops` zuletzt die Halte-Ebene geschrieben? Dann raeumt sie. */
  const runWrittenRef = useRef(false);
  const tripStopCoordsRef = useRef<string | null>(null);
  tripStopCoordsRef.current = stopCoordsFromRun(tripRun?.stops, tripStopId);

  // --- Karte einmal aufbauen ------------------------------------------------
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    /*
      MapLibre braucht einen Web Worker.

      Warum als statische Datei: der Next-Build kopiert den Worker NICHT ins
      Bundle, und `new URL("maplibre-gl/dist/...", import.meta.url)` zeigt
      nach dem Build ins Leere — Fehler "Worker failed to load", die Karte
      bleibt dann leer. Die Datei liegt deshalb unter
      `public/maplibre-gl-worker.mjs` (Kopie aus node_modules; bei einem
      maplibre-gl-Update erneuern).

      In der Vite-Vorschau loest Vite die Modul-URL selbst auf — dort faellt
      das Problem nicht auf, in der gebauten App schon.
    */
    if (typeof ml.setWorkerUrl === "function") {
      ml.setWorkerUrl("/maplibre-gl-worker.mjs");
    }

    const MapCtor = (ml as unknown as { Map: typeof ml.Map }).Map;
    const map = new MapCtor({
      container: containerRef.current,
      style: styleFor(layer),
      center: [11.3548, 46.4983],
      zoom: 13,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    // Debug-Handle wie `window.__cam`: im WebGL lässt sich sonst nicht prüfen,
    // ob eine Quelle Daten hat oder ein Layer existiert.
    (window as unknown as { __map?: ml.Map }).__map = map;
    // Zentrieren auch fuer die Fahrzeugschicht erreichbar machen.
    Object.defineProperty(map, "centerOn", {
      value: (target: CenterOn) => centerOnRef.current(target),
      configurable: true,
    });
    onMapReadyRef.current?.(map);

    map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
    map.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-right");

    /*
      Klick: erst pruefen, ob eine Haltestelle getroffen wurde. Ohne diese
      Pruefung setzt jeder Tipp auf einen Punkt zusaetzlich einen Kartenpunkt —
      in der Leaflet-Variante war genau das ein Fehler.

      Mit TREFFER_TOLERANZ statt exakt am Klickpunkt: die Haltestellen sind
      wenige Pixel gross (Groesse bewusst unveraendert), ein Finger ist rund
      40 px breit. Ein exakter Treffer war mit dem Finger praktisch nie zu
      landen — gemeldet am 29.10. („kann nicht antippen"). Leaflet hatte das
      ueber Marker-Icons mit Trefferflaeche geloest; MapLibre kennt das nicht,
      deshalb hier das Rechteck um den Finger.
    */
    /*
      Drehung melden: nach einer Geste steht die Karte schief, und der Knopf
      "nach Norden" soll sie zurueckholen koennen. Ohne diese Meldung bliebe
      der Zustand im Aufrufer auf 0 und der Knopf taete nichts.
    */
    map.on("rotateend", () => {
      bearingChangeRef.current?.(Math.round(map.getBearing()));
    });

    map.on("click", (e) => {
      const t = TREFFER_TOLERANZ;
      const box: [ml.PointLike, ml.PointLike] = [
        [e.point.x - t, e.point.y - t],
        [e.point.x + t, e.point.y + t],
      ];

      /*
        Reihenfolge: erst Cluster, dann Einzelpunkt. Beide mit derselben
        Toleranz — ein Tipp auf einen Cluster soll hineinzoomen, statt ins
        Leere zu gehen (bei Leaflet: `clusterclick`, zwei Stufen hinein).
      */
      /*
        Reihenfolge: erst Cluster, dann Einzelpunkt. Beide mit derselben
        Toleranz — ein Tipp auf einen Cluster soll hineinzoomen, statt ins
        Leere zu gehen (bei Leaflet: `clusterclick`, zwei Stufen hinein).

        MapLibre liefert `getClusterExpansionZoom` als PROMISE, nicht als
        Callback wie Mapbox GL JS. Der frueher hier benutzte Callback-Aufruf
        `(id, (err, zoom) => …)` wurde von MapLibre als Promise-Rueckgabe
        verworfen: der Guard `typeof clusterId === "number"` griff, der Aufruf
        lief, aber die Callback-Funktion wurde nie gerufen — deshalb passierte
        beim Tippen auf einen Cluster nichts.

        `queryRenderedFeatures` mit einer Box liefert den dichtesten Treffer
        zuerst nicht garantiert; der Cluster-Layer hat bei gleicher Trefferlage
        Vorrang, weil er zuerst abgefragt wird.
      */
      const cluster = map.queryRenderedFeatures(box, { layers: ["stops-cluster"] });
      /*
        Treffer melden — VOR jeder Reaktion, damit ein Aufrufer weiss, was der
        Klick getroffen hat (Halt, Cluster, nichts). Siehe `mapHit.ts`.
      */
      const gemeldet: MapHit = {
        point: { x: Math.round(e.point.x), y: Math.round(e.point.y) },
        stops: [],
        clusterId: null,
        stop: null,
      };

      if (cluster.length > 0) {
        const props = cluster[0].properties as { cluster_id?: number } | undefined;
        const clusterId = props?.cluster_id;
        gemeldet.clusterId = typeof clusterId === "number" ? clusterId : null;
        pointClickRef.current?.(gemeldet);
        const source = map.getSource(SOURCE_STOPS) as unknown as {
          getClusterExpansionZoom?: (id: number) => Promise<number>;
        };
        stopClickRef.current?.();
        if (typeof clusterId === "number" && source.getClusterExpansionZoom) {
          void source.getClusterExpansionZoom(clusterId).then(
            (zoom) => {
              /*
                MapLibre liefert den Zoom, bei dem der Cluster zerfaellt. Der
                Wert kann ueber `maxZoom` liegen (dann waere die Karte schon
                am Anschlag); deshalb begrenzen. Mindestens eine Stufe hinein,
                damit ein Tipp immer eine sichtbare Reaktion hat.
              */
              const maxZoom = map.getMaxZoom();
              const target = Math.min(
                Math.max(zoom, map.getZoom() + 1),
                Number.isFinite(maxZoom) ? maxZoom : zoom,
              );
              map.easeTo({ center: e.lngLat, zoom: target, duration: 400 });
            },
            () => {
              // Quelle ohne Cluster-Unterstuetzung: wenigstens eine Stufe hinein.
              map.easeTo({
                center: e.lngLat,
                zoom: Math.min(map.getZoom() + 2, map.getMaxZoom()),
                duration: 400,
              });
            },
          );
        } else {
          map.easeTo({
            center: e.lngLat,
            zoom: Math.min(map.getZoom() + 2, map.getMaxZoom()),
            duration: 400,
          });
        }
        return;
      }

      /*
        Steht ein Fahrzeug direkt auf der Haltestelle (Bus am Steig), gewinnt
        das Fahrzeug: der Nutzer hat den Bus angetippt, nicht den Halt. Sonst
        kam immer das Haltestellen-Popup, und das Fahrzeug-Popup war gar nicht
        erreichbar (gemeldet 12.11.).
      */
      const fahrzeug = map.queryRenderedFeatures(box, { layers: ["vehicles-dot"] });
      if (fahrzeug.length > 0) {
        pointClickRef.current?.(gemeldet);
        return;
      }

      const allStops = map.queryRenderedFeatures(box, {
        layers: ["stops-point"],
      }) as Array<{ properties?: unknown }>;
      const treffer = stopAtPoint(allStops);
      if (treffer) {
        gemeldet.stops = allStops
          .map((halt) => (halt.properties as { id?: unknown } | undefined)?.id)
          .filter((id): id is string => typeof id === "string");
        gemeldet.stop = { id: treffer.id, name: treffer.name, lat: treffer.lat, lon: treffer.lon };
        pointClickRef.current?.(gemeldet);
        stopClickRef.current?.();
        /*
          Erst zentrieren, dann das Popover oeffnen (Wunsch 31.10.): das Popup
          haengt an der Haltestelle und kann am Bildrand halb aus dem Bild
          ragen. Zentriert man zuerst, steht es immer lesbar.

          Der Versatz beruecksichtigt die Suchspalte links und das Blatt unten —
          dieselbe Rechnung wie beim Fokus (`focusX` in `fitPadding`), damit die
          Haltestelle im SICHTBAREN Feld landet, nicht hinter dem Panel.
        */
        const box = boxOf(map);
        const insets = {
          left: leftInsetRef.current,
          top: topInsetRef.current,
          bottom: bottomInsetRef.current,
        };
        const pad = fitPadding(box, insets);
        map.easeTo({
          center: [treffer.lon, treffer.lat],
          /* Zoom unangetastet: wer einen Punkt antippt, will ihn nicht
             ploetzlich groesser sehen. Nur verschieben. */
          zoom: map.getZoom(),
          duration: 350,
          /*
            `padding` verschiebt das Ziel in das Feld rechts der Suchspalte
            bzw. ueber das Blatt. `easeTo` rechnet es in den Zielpunkt ein,
            ein zweites `panBy` waere ein Sprung.
          */
          padding: {
            left: pad.topLeft[0] - 8,
            right: pad.bottomRight[0] - 8,
            top: pad.topLeft[1],
            bottom: Math.max(0, box.height - pad.strip.bottom),
          },
        });
        openStopPopup(map, treffer);
        return;
      }
      pointClickRef.current?.(gemeldet);
      /* Popup offen? Erst schliessen — ein kurzer Tipp raeumt nur ab.
         Das Fahrzeug-Popup schliesst die Fahrzeugschicht selbst. */
      if (popupRef.current) {
        popupRef.current.close();
        popupRef.current = null;
        return;
      }
      /*
        Kein Punkt mehr beim blossen Tippen: der entsteht erst nach bewusstem
        Halten (`pointerdown` unten), sonst landete man beim Wegtippen eines
        Popups ungewollt in der Adresswahl (Wunsch 12.11.).
      */
    });

    /*
      Long-Press: erst halten setzt einen Kartenpunkt. Auf der Leinwand, nicht
      im MapLibre-`click` — der feuert schon beim kurzen Tipp, und dort liesse
      sich „gehalten" nicht messen. Der Punkt wird erst gesetzt, wenn der
      Finger 500 ms still liegt; Wischen bricht ab (Wunsch 12.11.).
    */
    const canvasElement = map.getCanvas();
    let halte: LongPressState | null = null;
    let timer: number | null = null;
    let ausgeloest = false;

    const stopTimer = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      // Nur die primaere Taste und keine Mehrfinger-Geste (Zoomen).
      if (event.button !== 0 || event.isPrimary === false) return;
      const rect = canvasElement.getBoundingClientRect();
      halte = {
        startedAt: performance.now(),
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
      ausgeloest = false;
      stopTimer();
      timer = window.setTimeout(() => {
        if (!halte || ausgeloest) return;
        /*
          Auf einem Fahrzeug oder einer Haltestelle setzt ein langes Halten
          keinen Punkt: dort will man das Popup, nicht die Adresswahl. Der
          Klick-Handler der Karte behandelt den Treffer; hier nur abbrechen.
        */
        const t = 12;
        const box: [ml.PointLike, ml.PointLike] = [
          [halte.x - t, halte.y - t],
          [halte.x + t, halte.y + t],
        ];
        const aufTreffer = map.queryRenderedFeatures(box, {
          layers: ["stops-point", "vehicles-dot"].filter((id) => map.getLayer(id)),
        });
        if (aufTreffer.length > 0) return;
        ausgeloest = true;
        const punkt = map.unproject([halte.x, halte.y]);
        clickRef.current?.({ lat: punkt.lat, lon: punkt.lng });
      }, 500);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!halte) return;
      const rect = canvasElement.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (movedTooFar(halte, x, y)) {
        stopTimer();
        halte = null;
      }
    };

    const onPointerUp = () => {
      stopTimer();
      halte = null;
    };

    const onPointerLeave = () => {
      stopTimer();
      halte = null;
    };

    canvasElement.addEventListener("pointerdown", onPointerDown);
    canvasElement.addEventListener("pointermove", onPointerMove);
    canvasElement.addEventListener("pointerup", onPointerUp);
    canvasElement.addEventListener("pointercancel", onPointerUp);
    canvasElement.addEventListener("pointerleave", onPointerLeave);

    map.on("load", () => {
      /*
        Quellen und Layer an EINER Stelle (`addLayers`) — derselbe Weg laeuft
        nach jedem Stilwechsel. Vorher standen die `addSource`-Aufrufe nur
        hier, und nach `setStyle` fehlte die Quelle: keine Haltestellen
        (gemeldet 12.11.).
      */
      addLayers(map, paletteFor(layer));
      settleAppLayers(map);
      // Startwerte setzen, die vor `load` eingetroffen sind.
      applyStops(map, activeStops, activeIds);
      applyActivePoints(map, activeStops);
      applyConnection(map, connection);
      // setStyle legt die Layer mit Originalwerten an — Daempfung nachziehen.
      applyDim(map, Boolean(connection) || Boolean(tripRun), paletteFor(layer));
      applyMe(map, meMarkerRef, userLocation, t("place.ownLocation"));
    });

    return () => {
      stopTimer();
      canvasElement.removeEventListener("pointerdown", onPointerDown);
      canvasElement.removeEventListener("pointermove", onPointerMove);
      canvasElement.removeEventListener("pointerup", onPointerUp);
      canvasElement.removeEventListener("pointercancel", onPointerUp);
      canvasElement.removeEventListener("pointerleave", onPointerLeave);
      popupRef.current?.close();
      popupRef.current = null;
      meMarkerRef.current?.remove();
      meMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
    Haltestellen im Ausschnitt laden — wie in der Leaflet-Variante, nur ohne
    MarkerCluster-Plugin: die GeoJSON-Quelle clustert selbst.

    Das fehlte bisher komplett: `activeStops` sind nur Start/Ziel/Zwischenziel
    aus der Suche, nicht die Haltestellen der Umgebung. Die Karte zeigte
    deshalb ein leeres Netz (gemessen 05:40: Startbild ohne einen Punkt).
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    /**
     * Stand nach aussen melden: dieselben Punkte, die gerade gezeichnet wurden,
     * plus die `active`-Marke — so kann ein Test den erwarteten Punkt anklicken,
     * statt die Karte blind abzurastern.
     */
    const meldeStops = (stops: MapStop[]) => {
      stopsDrawnRef.current = stops;
      const aktiv = new Set(activeIdsRef.current.filter((id): id is string => typeof id === "string" && id !== ""));
      stopsOutRef.current?.(
        stops.map((stop) => ({ ...stop, active: aktiv.size === 0 || aktiv.has(stop.id) })),
      );
    };

    const refresh = () => {
      window.clearTimeout(stopsTimerRef.current);
      stopsTimerRef.current = window.setTimeout(async () => {
        const run = ++stopsRunRef.current;
        const zoom = map.getZoom();
        if (zoom < STOPS_ZOOM) {
          // Ausgezoomt: keine Punkte, sonst steht das ganze Tal voller Kreise.
          applyStops(map, [], activeIdsRef.current);
          meldeStops([]);
          return;
        }
        const b = map.getBounds();
        const bounds = {
          minLat: b.getSouth(),
          minLon: b.getWest(),
          maxLat: b.getNorth(),
          maxLon: b.getEast(),
        };
        const cache = stopsCacheRef.current;
        const key = boundsKey(bounds, langRef.current as "de" | "it" | "en");

        /*
          Treffer im Client-Cache: sofort zeichnen, ohne EFA. Das ist der
          Normalfall „hin und zurueck" — vorher lief dort dieselbe 2–4-s-Anfrage
          wie fuer einen wirklich neuen Ausschnitt.
        */
        const cached = cache?.get(key) ?? null;
        if (cached) {
          applyStops(map, cached, activeIdsRef.current);
          applyActivePoints(map, activeStopsRef.current);
          meldeStops(cached);
          return;
        }

        /*
          Kein Treffer: waehrend der Anfrage bleiben die ALTEN Punkte stehen —
          geleert wird erst, wenn ein neuer Satz da ist (`applyStops` unten).
          Ein Fehlschlag leert bewusst NICHT: sonst waere die Karte nach einer
          Zeitueberschreitung leer, bis man erneut verschiebt.
        */
        let next: Awaited<ReturnType<typeof loadStopsInBounds>> | null = null;
        try {
          next = await loadStopsInBounds(bounds, zoom, langRef.current);
        } catch {
          next = null;
        }
        // Ein neuerer Lauf hat uebernommen — diese Antwort ist veraltet.
        if (run !== stopsRunRef.current) return;
        if (!next) return;
        cache?.set(key, next);
        applyStops(map, next, activeIdsRef.current);
        meldeStops(next);
        // Aktive Punkte nachsetzen: in einer eigenen Quelle, damit der Refresh
        // sie nicht mit den Umgebungs-Haltestellen ueberschreibt.
        applyActivePoints(map, activeStopsRef.current);
      }, PAN_DEBOUNCE_MS);
    };

    map.on("moveend", refresh);
    // Erster Lauf, sobald Stil und Quellen stehen.
    if (map.isStyleLoaded()) refresh();
    else map.once("load", refresh);

    return () => {
      map.off("moveend", refresh);
      window.clearTimeout(stopsTimerRef.current);
    };
  }, []);

  // --- Stilwechsel ----------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    /*
      Auf den geladenen Stil warten, statt abzubrechen.

      Das stand hier als `if (!map.isStyleLoaded()) return;` — und genau das
      war der Fehler (gemeldet 12.11.): Wird umgeschaltet, waehrend der Stil
      noch laedt (erster Aufbau, langsames Netz, oder direkt nach dem Wechsel
      der Darstellung), lief der Effekt ins Leere. Der Wechsel wurde danach
      NIE nachgeholt, weil `layer` sich nicht mehr aenderte — die Karte blieb
      im alten Satz, bis die Seite neu geladen wurde.
    */
    const wechseln = () => {
      /*
        Noch einmal pruefen: Zwischen `load` und diesem Lauf kann ein anderer
        Stil gesetzt worden sein. `getStyle()?.name` ist die Wahrheit, nicht
        der Zustand.
      */
      if (map.getStyle()?.name === layer) return;

      map.setStyle(styleFor(layer));
      /*
        setStyle raeumt ALLE Quellen und Layer weg. Deshalb danach alles neu
        aufbauen und die aktuellen Daten erneut setzen — sonst ist die Karte
        nach einem Stilwechsel leer.
      */
      map.once("styledata", () => {
        addLayers(map, paletteFor(layer));
        // Neu geordnet, weil setStyle die App-Layer wieder hinten anhaengt.
        settleAppLayers(map);
        applyStops(map, activeStops, activeIds);
        applyActivePoints(map, activeStops);
        applyConnection(map, connection);
        // setStyle legt die Layer mit Originalwerten an — Daempfung nachziehen.
        applyDim(map, Boolean(connection) || Boolean(tripRun), paletteFor(layer));
        applyMe(map, meMarkerRef, userLocation, t("place.ownLocation"));
        /*
          Haltestellen neu setzen — und zwar MIT dem zuletzt geladenen Satz.

          Vorher stand hier nur `map.fire("moveend")`: der Refresh laedt dann zwar
          neu, aber (a) ueber eine API-Antwort bzw. den Zwischenspeicher statt
          sofort, und (b) nur, wenn der Stil schon als geladen gilt. Beim Wechsel
          der Theme-Einstellung (hell -> dunkel -> automatisch) war das Fenster
          zwischen `styledata` und dem naechsten `moveend` sichtbar leer: keine
          Haltestellen, keine Linie (gemeldet 31.10.).

          `stopsDrawnRef` haelt den zuletzt gezeichneten Satz — damit steht die
          Karte im selben Moment wieder vollstaendig da, in dem der neue Stil
          greift.
        */
        applyStops(map, stopsDrawnRef.current, activeIdsRef.current);
        map.fire("moveend");
      });
    };

    /*
      Karte noch nicht bereit: Wechsel an `load` haengen und in der Aufraeum-
      funktion wieder loesen, damit ein zweiter schneller Klick keinen zweiten
      Handler hinterlaesst.
    */
    if (!map.isStyleLoaded()) {
      map.once("load", wechseln);
      return () => {
        map.off("load", wechseln);
      };
    }

    wechseln();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer]);

  /*
    Kartenausrichtung. `rotateTo` animiert nur bei tatsaechlicher Aenderung —
    ein Aufruf mit demselben Wert kostet nichts.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (Math.abs(map.getBearing() - bearing) < 0.5) return;
    map.easeTo({ bearing, duration: 300 });
  }, [bearing]);

  /*
    Stil fertig geladen — Daten nachsetzen.

    Gemessen 29.10. in der gebauten App (Flag `maplibre`): Stopps und Route
    waren im Zustand da, `MapViewLibre` baute Quellen und Layer auch an, aber
    `route-line` blieb unsichtbar und `getSource("route")` lieferte 0 Features.
    Ursache: die Daten-Effekte unten laufen EINMAL nach dem ersten Render. Zu
    dem Zeitpunkt ist der Stil noch nicht geladen (`isStyleLoaded()` false),
    also gibt es die Quellen noch nicht und der Effekt bricht ab — beim
    fertigen Stil wiederholt ihn niemand. `stops` faellt nicht auf, weil
    `moveend` sie ohnehin nachlaedt; die Verbindung wurde nie gezeichnet.
  */
  useEffect(() => {
    let attached = false;
    let timer: number | undefined;
    let restore = () => {};

    const attach = () => {
      const map = mapRef.current;
      if (!map || attached) return;
      attached = true;
      window.clearInterval(timer);
      const run = () => restore();
      if (map.isStyleLoaded() && map.getLayer("route-line")) run();
      else map.once("load", run);
    };
    restore = () => {
      const map = mapRef.current;
      if (!map || !map.getSource(SOURCE_ROUTE)) return;
      applyStops(map, activeStopsRef.current, activeIdsRef.current);
      applyConnection(map, connectionRef.current);
      applyRunStops(
        map,
        tripRunRef.current,
        tripStopIdRef.current,
        tripStopCoordsRef.current,
        connectionRef.current,
        runWrittenRef,
      );
      applyMe(
        map,
        meMarkerRef,
        userLocationRef.current,
        tRef.current("place.ownLocation"),
      );
    };

    // Der eigene Effekt laeuft vor dem Aufbau-Effekt des Elternteils (React
    // arbeitet Kind-Effekte zuerst ab), `mapRef` ist dann noch leer.
    attach();
    if (!attached) timer = window.setInterval(attach, 100);
    return () => {
      window.clearInterval(timer);
      const map = mapRef.current;
      if (map) map.off("load", restore);
    };
  }, []);

  // --- Daten ---------------------------------------------------------------
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(SOURCE_STOPS)) return;
    /*
      Zwei Ziele: die geladenen Haltestellen bekommen nur ihre `active`-Marke
      (Daempfung), die aktiven Punkte ihre eigene Quelle. In einer gemeinsamen
      Quelle ueberschrieb der `moveend`-Refresh die aktiven Punkte.

      Achtung — hier stand `activeStopsRef.current`, der Stand vom LETZTEN
      Render. `applyStops` schreibt damit die GANZE Haltestellenquelle, und der
      Effekt laeuft bei jedem neuen `activeStops`-Array: das sind nur Start,
      Ziel und Zwischenziel aus der Suche, NICHT die Umgebungs-Haltestellen
      (gemeldet 30.10.: „nach 20–30 s verschwinden die anderen Punkte, Ziehen
      holt sie zurueck"). Der 30-s-Takt der Abfahrten aktualisiert `active`
      in `activeIds`, der Effekt schrieb die Quelle neu — und dann waren nur
      noch drei Punkte drin. Jetzt bleibt der geladene Satz stehen
      (`stopsDrawnRef`), dieser Effekt setzt nur die Marken.
    */
    applyStops(map, stopsDrawnRef.current, activeIds);
    applyActivePoints(map, activeStops);
  }, [activeStops, activeIds]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(SOURCE_ROUTE)) return;
    applyConnection(map, connection);
  }, [connection]);

  /*
    Haltestellen und Cluster daempfen, solange eine Route gezeigt wird: der
    Blick soll auf der Linie liegen. In Leaflet lag dafuer `fp-dimmed` auf dem
    `markerPane` (CSS `grayscale(0.75) opacity(0.45)`); MapLibre kennt keine
    Panes, deshalb hier die Layer-Paint-Werte umschalten.

    Gedämpft werden genau die Elemente, die NICHT zur gezeigten Fahrt gehoeren:
    alle Haltestellen (`stops-point`, `stops-cluster`) und ihre Beschriftung.
    Die Halte der Route selbst liegen in `route-stops`/`route-run-stops` und
    bleiben unveraendert.

    `filter` waere der CSS-Weg, aber MapLibre kann keinen Graustufen-Filter auf
    einzelne Layer legen. Ersatz: entsaettigte Farbe plus halbe Deckkraft —
    dieselbe Wirkung, nur pro Layer statt pro Pane.
  */
  useEffect(() => {
    applyDim(mapRef.current, Boolean(connection) || Boolean(tripRun), paletteFor(layer));
    // `layer` gehoert dazu: die Palette haengt am Stil (hell/dunkel).
  }, [connection, tripRun, layer]);

  /*
    Laufende Fahrt: die Halte der Sequenz in dieselbe Quelle wie die Halte der
    Verbindung. Eine Verbindung hat Vorrang — ihre Halte zeigen Start, Ziel
    und Umstieg; die Sequenz der Fahrt tritt dann zurueck, sonst laegen zwei
    Punktsaetze uebereinander am selben Halt.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(SOURCE_TRIP_STOPS)) return;
    applyRunStops(
      map,
      tripRun,
      tripStopId,
      stopCoordsFromRun(tripRun?.stops, tripStopId),
      connection,
      runWrittenRef,
    );
  }, [tripRun, tripStopId, connection]);

  useEffect(() => {
    const map = mapRef.current;
    // Kein `getSource`-Guard mehr: der Standort ist ein HTML-Marker, keine
    // GeoJSON-Quelle. Ein fehlender Guard haette ihn beim ersten Render
    // verworfen, bevor die Karte steht — der Marker prueft das selbst.
    if (!map) return;
    applyMe(map, meMarkerRef, userLocation, t("place.ownLocation"));
  }, [userLocation, t]);

  /*
    Die Karte meldet ihren echten Zustand nach draussen.

    Warum der Umweg ueber den Aufrufer und nicht einfach im Effekt gemessen:
    Kamera-Aenderungen laufen in MapLibre als Animation (`easeTo`, `fitRoute`).
    Der Zustand steht erst nach dem `moveend` fest — und ohne diese Rueckmeldung
    konnte niemand pruefen, ob ein Fokus wirklich angekommen ist (gemeldet
    30.10., „wird nicht hingezoonmt").
  */
  const cameraRef = useRef(onCameraChange);
  cameraRef.current = onCameraChange;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const melden = () => {
      const center = map.getCenter();
      cameraRef.current?.({
        lat: center.lat,
        lon: center.lng,
        zoom: map.getZoom(),
      });
    };
    map.on("moveend", melden);
    map.once("load", melden);
    return () => {
      map.off("moveend", melden);
    };
  }, []);

  /*
    Fokus: nur wenn keine Verbindung gezeichnet wird (die hat Vorrang und
    passt sich selbst ein). Der sichtbare Bereich wird um `leftInset`
    beschnitten — sonst liegt der Punkt hinter dem Detail-Panel, weil MapLibre
    wie Leaflet auf die volle Containerbreite zentriert.

    `padding` statt `offset`: MapLibre rechnet es in den `easeTo`-Zielpunkt ein,
    ein nachtraegliches `panBy` waere ein zweiter Sprung.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const coords = parseCoords(focusPoint);
    if (!coords) return;
    /*
      `connection` blockiert NICHT mehr — es verschiebt nur.

      Vorher stand hier `if (!coords || connection) return`: solange eine
      Verbindung als Vorschau gezeichnet war, lief der Fokus nie, und der Key
      wurde auch nicht gesetzt. Erst wenn die Verbindung wegfiel (anderer
      Modus, anderes Ziel), holte die Kamera den alten Punkt. Genau das sah
      aus wie „es zoomt erst, wenn ich woanders hintippe" (gemeldet 30.10.).

      Zwei Laeufe zur selben Zeit sind unschaedlich: `fitRoute` passt die
      Route ein, der Fokus setzt den Punkt — der SPAETERE gewinnt, und das ist
      immer der Fokus, weil er auf eine bewusste Auswahl folgt.
    */
    const key = `${focusToken ?? focusPoint}:${focusZoom ?? ""}:${leftInsetRef.current}`;
    if (lastFocusRef.current === key) return;
    lastFocusRef.current = key;

    const width = map.getCanvas().clientWidth || map.getContainer().clientWidth;
    const left = Math.max(0, Math.min(leftInsetRef.current ?? 0, Math.round(width * 0.6)));
    /*
      `focusZoom` ist optional — die Defaults oben (`focusZoom = null`) gelten
      NUR fuer undefinierte Props, nicht fuer ein ausdrueckliches `null`. Ohne
      diesen Vergleich stand hier `null` und `easeTo` sprang still auf MapLibres
      Mindestzoom 0: die Haltestelle schrumpfte auf einen Pixel (gemeldet
      30.10., „wird nicht auf die Haltestelle gezoomt").
    */
    const zoom =
      typeof focusZoom === "number" && focusZoom > 0 ? focusZoom : map.getZoom();
    map.easeTo({
      center: [coords.lon, coords.lat],
      zoom,
      duration: 600,
      padding: { left, right: 0, top: 0, bottom: 0 },
    });
    /*
      Wie in der Leaflet-Variante: der Aufrufer soll den Punkt danach
      vergessen. Ohne den Rueckruf bleibt ein Standort-Fokus fuer immer
      gesetzt und holt die Karte beim naechsten Update zurueck.
    */
    focusDoneRef.current?.();
    /*
      `connection` bleibt draussen: der Effekt soll beim Wechsel der
      Verbindung NICHT erneut zentrieren. Die Route passt sich selbst ein.
    */
  }, [focusPoint, focusToken, focusZoom]);

  /*
    Steige laden. Ziel ist der angetippte Punkt, sonst die Haltestelle des
    Abfahrtsmodus — dieselbe Rangfolge wie in der Leaflet-Variante
    (`popupStop ?? platformStop`), hier ueber `tripStopId` fuer den Punkt und
    `platformStop` fuer die Haltestelle.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(SOURCE_PLATFORMS)) return;

    /*
      Steige ab z15 zeichnen (dieselbe Stufe, auf die der Fokus die
      Haltestelle zieht); darunter waeren es Kugeln ohne Bedeutung. Der Layer
      hat `minzoom: 15`, die Daten werden trotzdem gesetzt — so ist beim
      Hineinzoomen sofort alles da, ohne Nachladen.
    */
    const target = platformStop;
    if (!target) {
      (map.getSource(SOURCE_PLATFORMS) as { setData?: (d: unknown) => void } | undefined)?.setData?.({
        type: "FeatureCollection",
        features: [],
      });
      return;
    }

    let cancelled = false;
    (async () => {
      const platforms = await loadPlatforms(target.id, langRef.current).catch(() => []);
      if (cancelled) return;
      (map.getSource(SOURCE_PLATFORMS) as { setData?: (d: unknown) => void } | undefined)?.setData?.(
        platformsToGeoJson(target, platforms),
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [platformStop]);

  /*
    Fahrspur einer laufenden Fahrt: der echte Weg des Fahrzeugs, wie ihn
    `tripRun.path` liefert (dasselbe "lon,lat"-Format wie eine Etappe).
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(SOURCE_TRIP_RUN)) return;
    const path = tripRun?.path ?? null;
    const line = parsePathToGeoJson(path);

    /*
      Am eigenen Halt teilen — dieselbe Aussage wie in der Leaflet-Variante:
      gefahrener Teil gedaempft, kommender Teil in der Markenfarbe. Die Spur
      selbst kennt keine Haltestellen; der Schnittpunkt ist der naechste
      Spurpunkt zu unserer Haltestelle.
    */
    const ourStop = tripRun?.stops.find((stop) => tripStopId && stop.id === tripStopId) ?? null;
    const ourPoint = ourStop?.coords ? parsePathToGeoJson(ourStop.coords)[0] : null;
    const schnitt =
      ourPoint && line.length > 1
        ? nearestPathIndex(
            line.map(([lon, lat]) => [lat, lon] as [number, number]),
            { lat: ourPoint[1], lon: ourPoint[0] },
          )
        : -1;
    const teile =
      schnitt > 0 && schnitt < line.length - 1
        ? [
            { teil: line.slice(0, schnitt + 1), phase: "past" },
            { teil: line.slice(schnitt), phase: "ahead" },
          ]
        : [{ teil: line, phase: "ahead" }];

    (map.getSource(SOURCE_TRIP_RUN) as { setData?: (d: unknown) => void } | undefined)?.setData?.({
      type: "FeatureCollection",
      features: teile
        .filter((t) => t.teil.length > 1)
        .map((t) => ({
          type: "Feature" as const,
          geometry: { type: "LineString" as const, coordinates: t.teil },
          properties: { phase: t.phase },
        })),
    });

    /*
      Fahrspur einpassen, sobald sie da ist — aber nur, wenn keine Verbindung
      gezeichnet wird: die hat Vorrang und passt sich selbst ein.
    */
    if (line.length > 1 && !connection) {
      fitRoute(map, line, {
        left: leftInsetRef.current,
        top: topInsetRef.current,
        bottom: bottomInsetRef.current,
      });
    }
  }, [tripRun, tripStopId, connection]);

  /*
    Etappen-Fokus: auf den gewaehlten Abschnitt zoomen, sonst auf die ganze
    Route. Ersetzt den Leaflet-Effekt, der dieselbe Rechnung mit `fitPadding`
    machte — die Formel steht jetzt in `libreCamera`.
  */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !connection) return;

    const points =
      focusedLegIndex == null
        ? connectionPoints(connection)
        : legPoints(connection, focusedLegIndex);
    if (points.length === 0) return;

    /*
      Die Insets sind im Dep-Array, weil das Sheet beim Start der Suche noch
      klein ist und erst danach aufgezogen wird. Nachgezogen wird nur, wenn ein
      Rand wirklich gewandert ist — sonst flog die Karte bei jeder Bewegung.

      Und gemessen (29.10.): kurz nach dem Umschalten meldet das Sheet noch
      einen Zwischenstand (Inset 524), 400 ms spaeter den Endstand (508).
      Auf den Zwischenstand eingepasst wirkt die Route schief — deshalb erst
      warten, dann EINMAL mit dem dann gueltigen Rand einpassen.
    */
    const usedInsets = {
      left: leftInsetRef.current,
      top: topInsetRef.current,
      bottom: bottomInsetRef.current,
    };
    /*
      Der Schluessel enthaelt die Route selbst, nicht nur ihre Laenge: sonst
      galt „schon eingepasst", sobald zwei Verbindungen gleich viele Etappen
      hatten — und die Kamera blieb beim Wechsel auf der alten stehen
      (gemessen 30.10.). Abfahrt und Ankunft unterscheiden zwei Verbindungen
      zuverlaessig.
    */
    const subject = `${connection.depart ?? ""}-${connection.arrive ?? ""}:${focusedLegIndex ?? "all"}:${connection.legs?.length ?? 0}`;
    const vorher = lastFitInsetsRef.current;
    const schonEingepasst = lastFitSubjectRef.current === subject && vorher != null;
    if (schonEingepasst && !shouldRefitOnInsets(vorher, usedInsets)) return;

    const timer = window.setTimeout(() => {
      /* Erst JETZT lesen: `setTimeout` haelt die Werte des Renders fest, der
         Timer laeuft aber nach der Sheet-Animation. */
      const final = {
        left: leftInsetRef.current,
        top: topInsetRef.current,
        bottom: bottomInsetRef.current,
      };
      if (schonEingepasst && vorher && !shouldRefitOnInsets(vorher, final)) return;
      lastFitSubjectRef.current = subject;
      lastFitInsetsRef.current = final;
      fitRoute(map, points, final, focusedLegIndex == null ? ROUTE_MAX_ZOOM : LEG_MAX_ZOOM);
    }, schonEingepasst ? 600 : 350);

    return () => window.clearTimeout(timer);
  }, [connection, focusedLegIndex, leftInset, topInset, bottomInset]);

  return (
    <div ref={containerRef} className={className} style={{ position: "absolute", inset: 0 }}>
      {/*
        Fahrzeuge als eigene Schicht auf demselben Kartenobjekt: eigener
        Datenzyklus (5 s), eigene Klick-Handler, eigener Popup-Root. Im
        Aufbau-Effekt dieser Datei hätte jeder Tick den Kartenaufbau berührt.
      */}
      {vehicleSlot}
    </div>
  );
}


// ---------------------------------------------------------------------------

/** Layer einmal anlegen; idempotent, damit ein Stilwechsel sie neu bauen kann. */

/**
 * Farbpalette zur aktuellen Karte.
 *
 * `legColors(false)`/`LIGHT.*` galten ueberall — damit trug die dunkle Karte
 * die hellen Linien- und Punkt-Farben (gemeldet 30.10.). Die Palette folgt
 * jetzt dem Stil: `contrast` ist der dunkle Satz, `standard` der helle,
 * `satellit` der helle (das Luftbild ist hell, heller Text braucht den
 * dunklen Halo aus LIGHT).
 */

function addLayers(map: ml.Map, palette: ReturnType<typeof paletteFor>) {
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
      filter: ["in", ["get", "role"], ["literal", ["start", "ours", "end"]]],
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
    Schnittpunkt kommt aus der Quelle (`phase`, siehe Effekt oben).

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

}

/**
 * Haltestellen und Cluster daempfen, solange eine Route gezeigt wird.
 *
 * In Leaflet lag dafuer `fp-dimmed` auf dem `markerPane` (CSS
 * `grayscale(0.75) opacity(0.45)`); MapLibre kennt keine Panes, deshalb hier
 * die Layer-Paint-Werte umschalten.
 *
 * Gedämpft werden genau die Elemente, die NICHT zur gezeigten Fahrt gehoeren:
 * alle Haltestellen (`stops-point`, `stops-cluster`) und ihre Beschriftung.
 * Die Halte der Route selbst liegen in `route-stops`/`route-run-stops` und
 * bleiben unveraendert.
 *
 * Als eigene Funktion, weil sie an ZWEI Stellen laufen muss: beim Wechsel der
 * Verbindung und nach jedem Stilwechsel. `setStyle` baut alle Layer neu mit
 * den Originalwerten — ohne zweiten Aufruf war die Daempfung nach einem
 * Kartenwechsel wieder weg (gemeldet 29.10.).
 */
function applyDim(
  map: ml.Map | null,
  dim: boolean,
  palette: ReturnType<typeof paletteFor>,
): void {
  if (!map) return;
  const stopsColors = legColors(palette === DARK);

  if (map.getLayer("stops-point")) {
    map.setPaintProperty(
      "stops-point",
      "circle-color",
      dim
        ? palette.stopMuted
        : [
            "match",
            ["get", "kind"],
            "train", stopsColors.train,
            "bus", stopsColors.bus,
            "cableway", stopsColors.cableway,
            "replacement", stopsColors.replacement,
            stopsColors.bus,
          ],
    );
    map.setPaintProperty(
      "stops-point",
      "circle-opacity",
      dim ? 0.35 : ["case", ["get", "active"], 1, 0.55],
    );
  }
  if (map.getLayer("stops-cluster")) {
    map.setPaintProperty("stops-cluster", "circle-color", dim ? palette.stopMuted : palette.stop);
    map.setPaintProperty("stops-cluster", "circle-opacity", dim ? 0.35 : 0.92);
  }
  if (map.getLayer("stops-label")) {
    map.setPaintProperty("stops-label", "text-opacity", dim ? 0.35 : 1);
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
function settleAppLayers(map: ml.Map): void {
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
  ];

  for (const id of UNTEN_NACH_OBEN) {
    if (!map.getLayer(id)) continue;
    // Ohne Ziel: an das Ende des Stapels, also nach oben.
    map.moveLayer(id);
  }
}

function applyStops(
  map: ml.Map,
  stops: MapStop[],
  activeIds: Array<string | null | undefined>,
) {
  const src = map.getSource(SOURCE_STOPS) as { setData?: (d: unknown) => void } | undefined;
  const active = new Set(activeIds.filter((id): id is string => typeof id === "string" && id !== ""));
  src?.setData?.({
    type: "FeatureCollection",
    features: stops.map((s) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] },
      properties: {
        id: s.id,
        name: s.name,
        kind: motKind(s.mot),
        // lat/lon gehoeren mit: stopAtPoint() verwirft Features ohne
        // Koordinaten, und das Popup braucht sie fuer den Haltestellen-Link.
        lat: s.lat,
        lon: s.lon,
        active: active.size === 0 || active.has(s.id),
      },
    })),
  });
}

/**
 * Aktive Punkte (Start, Ziel, Zwischenziel, getippter Kartenpunkt) in ihre
 * EIGENE Quelle schreiben.
 *
 * Getrennt von `applyStops`, weil jeder `moveend`-Refresh die Haltestellen-
 * Quelle komplett neu beschreibt — in derselben Quelle verschwand der
 * getippte Kartenpunkt, sobald die Umgebungs-Haltestellen geladen waren
 * (gemeldet 29.10.). In Leaflet lag er im `activePane` und war davon
 * unberuehrt.
 */
function applyActivePoints(map: ml.Map, stops: MapStop[]) {
  const src = map.getSource(SOURCE_ACTIVE) as { setData?: (d: unknown) => void } | undefined;
  src?.setData?.({
    type: "FeatureCollection",
    features: stops.map((s) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [s.lon, s.lat] },
      properties: { name: s.name },
    })),
  });
}

/**
 * Zeichnet die Verbindung? Genau eine Stelle entscheidet, wer die Halte-Ebene
 * schreibt — sonst loeschen sich zwei Effekte gegenseitig.
 */
function connectionDrawn(connection: Connection | null): boolean {
  return legsToFeatures(connection).length > 0;
}

function applyConnection(map: ml.Map, connection: Connection | null) {
  const lineSrc = map.getSource(SOURCE_ROUTE) as { setData?: (d: unknown) => void } | undefined;
  const endSrc = map.getSource(SOURCE_ENDPOINTS) as { setData?: (d: unknown) => void } | undefined;
  const stopsSrc = map.getSource(SOURCE_TRIP_STOPS) as { setData?: (d: unknown) => void } | undefined;

  if (!connection) {
    lineSrc?.setData?.({ type: "FeatureCollection", features: [] });
    endSrc?.setData?.({ type: "FeatureCollection", features: [] });
    /*
      Die Halte-Ebene wird hier NICHT geleert: `route-stops` ist auch die
      Ebene der laufenden Fahrt (`route-run-stops`, `route-ours`), und die
      steht im Abfahrtsmodus ohne Verbindung da. Sie zu leeren ist Aufgabe von
      `applyRunStops` — genau eine Stelle schreibt die Quelle.
    */
    return;
  }

  const features = legsToFeatures(connection);
  lineSrc?.setData?.({ type: "FeatureCollection", features });
  endSrc?.setData?.({ type: "FeatureCollection", features: endpointsOf(features) });
  if (features.length > 0) {
    stopsSrc?.setData?.({ type: "FeatureCollection", features: stopFeaturesOf(connection) });
  }
}

/**
 * Halte einer laufenden Fahrt in die Halte-Ebene schreiben.
 *
 * Warum hier und nicht in `applyConnection`: eine Verbindung hat Vorrang, ihre
 * Punkte sagen Start, Ziel und Umstieg. Im Abfahrtsmodus gibt es keine
 * Verbindung, dort gehoert die Ebene der Fahrt — mit ALLEN Halten, samt
 * Koordinaten (EFA liefert sie in `stopSeq[].ref.coords`).
 *
 * Nur der Schreibende raeumt: diese Funktion leert die Quelle dann, wenn sie
 * selbst zuletzt geschrieben hat (`runWrittenRef`) und die Fahrt verschwindet.
 * So bleibt nach dem Schliessen der Verbindung nicht der Fahrt-Stand stehen,
 * und eine gezeichnete Verbindung wird nicht durch ein spaetes `null`
 * geloescht.
 */
function applyRunStops(
  map: ml.Map,
  run: TripRun | null,
  stopId: string | null,
  oursCoords: string | null,
  connection: Connection | null,
  written: { current: boolean },
) {
  const src = map.getSource(SOURCE_TRIP_STOPS) as { setData?: (d: unknown) => void } | undefined;
  if (!src) return;

  if (connectionDrawn(connection)) {
    // Verbindung gewinnt: sie schreibt die Quelle, hier nur Buchhaltung.
    written.current = false;
    return;
  }

  const features =
    run && run.stops.length > 0 ? runStopFeatures(run.stops, stopId, oursCoords) : [];

  if (features.length === 0) {
    if (written.current) src.setData?.({ type: "FeatureCollection", features: [] });
    written.current = false;
    return;
  }

  src.setData?.({ type: "FeatureCollection", features });
  written.current = true;
}

/**
 * Eigener Standort als HTML-Marker — wie in der Leaflet-Fassung.
 *
 * Warum kein Kreis-Layer: MapLibre kann `circle-radius` nicht zeitgesteuert
 * animieren. Die Spec kennt nur `transition` (Uebergang zwischen zwei Werten,
 * kein Dauerlauf) und Ausdruecke ueber Zoom und Feature-Daten — keinen
 * Zeitbezug, kein `sin`. Ein `requestAnimationFrame`-Loop waere moeglich, kostet
 * aber einen Map-Repaint pro Frame.
 *
 * Ein `Marker` mit HTML-Element umgeht das: die Animation laeuft als CSS im
 * Compositor, `prefers-reduced-motion` greift automatisch, und es ist exakt
 * dieselbe Optik wie vorher (`.user-dot`, `@keyframes fp-user-ping`).
 *
 * Der Marker liegt in einem eigenen DOM-Container ueber der Leinwand — beim
 * Standort ist das richtig, er soll immer obenauf sein.
 */
function applyMe(
  map: ml.Map,
  markerRef: { current: ml.Marker | null },
  userLocation: string | null,
  label: string,
): void {
  const coords = parseCoords(userLocation);

  if (!coords) {
    markerRef.current?.remove();
    markerRef.current = null;
    return;
  }

  if (!markerRef.current) {
    const el = document.createElement("div");
    el.className = "user-dot";
    el.innerHTML =
      '<span class="user-dot__pulse" aria-hidden="true"></span>' +
      '<span class="user-dot__core" aria-hidden="true"></span>';
    /*
      Groesse und Anker wie Leaflet (18x18, Mitte) — sonst sitzt der Punkt
      neben dem Ring und beide neben der echten Position.
    */
    markerRef.current = new ml.Marker({ element: el, anchor: "center" })
      .setLngLat([coords.lon, coords.lat])
      .addTo(map);
  } else {
    markerRef.current.setLngLat([coords.lon, coords.lat]);
  }

  const el = markerRef.current.getElement();
  el.title = label;
  el.setAttribute("aria-label", label);
}

/** Rolle eines Halts auf der Karte (Start, unsere Haltestelle, Ziel, Zwischenhalt). */
export type { RunStopRole } from "./runStops";

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useT, useLocale } from "@/i18n/provider";
import * as ml from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

import { addLayers, settleAppLayers, useMapStyleSwitch } from "./hooks/useMapLayers";
import { useMapInstance } from "./hooks/useMapInstance";
import { useMapStops } from "./hooks/useMapStopsLayers";
import { useMapRoute } from "./hooks/useMapRoute";
import { useMapClick } from "./hooks/useMapClick";
import { useMapPopup } from "./hooks/useMapPopup";
import { centerOnTarget, type CenterOn, useMapFocus } from "./hooks/useMapFocus";
import { useMapFollow } from "./hooks/useMapFollow";
import { useMapUserLocation } from "./hooks/useMapUserLocation";
import { useMapTripRun } from "./hooks/useMapTripRun";
import { useMapPlatforms } from "./hooks/useMapPlatforms";
import { useMapGeofence } from "./hooks/useMapGeofence";
import { createCameraController, type CameraController } from "./camera/controller";
import type { MapHit } from "./mapHit";
import type { Connection } from "@/domain/connection";
import type { TripRun } from "@/domain/departure";
import type { CompanionGeofence } from "@/domain/companion";
import type { MapStop } from "./toMapStops";
import type { Layer } from "./mapLayer";
import type { MapLang } from "./styles";
import { paletteFor } from "./stopsLayers";
import { stopCoordsFromRun } from "./runStops";
import { useBackLayer } from "@/hooks/useBackLayer";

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
 *
 * Aufbau dieser Datei: nur noch Verdrahtung. Die Arbeit steckt in `hooks/` —
 * eine Datei je Aufgabe (Karte, Haltestellen, Route, Klick, Popup, Fokus,
 * Standort, Fahrspur, Steige). Jeder Hook bekommt die Karte und haengt seine
 * Effekte selbst an; die Props bleiben unveraendert die Schnittstelle.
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
  /** Schlichtes Tippen auf die freie Karte (nichts getroffen, kein Popup). */
  onMapTap?: () => void;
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
   * Karte folgt dem eigenen Standort (Fahrtbegleiter aktiv): zentriert bei
   * jeder Positionsaenderung und nach Klick/Ziehen auf der Standort-Mitte neu.
   */
  followUserLocation?: boolean;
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
  onStopPopupOpen?: (stop: MapStop & { lat: number; lon: number }) => void;
  /** Karte steht (Stil geladen): Aufrufer bekommt das MapLibre-Objekt. */
  onMapReady?: (map: ml.Map) => void;
  /** Fangbereiche des Fahrtbegleiters (null = aus): gestrichelte Kreise in Metern. */
  geofence?: CompanionGeofence[] | null;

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
   * Drehung der Karte in Grad (0 = Norden oben). Der Aufrufer haelt den Wert
   * (Kartenmodus "Norden" oder "Kurs folgen") und bietet dafuer einen Knopf an;
   * hier wird er nur angewandt.
   */
  /**
   * Ausrichtung in Grad, die die Karte einnehmen soll. `null` heisst: nicht
   * ausrichten — im Modus „frei drehen" gehoert die Ausrichtung dem Finger.
   */
  bearing?: number | null;
  /** Karte wurde gedreht (Geste oder `easeTo`) — der Aufrufer merkt es sich. */
  onBearingChange?: (bearing: number) => void;
  /**
   * Drehen per Geste sperren. Die Kartenmodi geben die Ausrichtung vor
   * (Norden bzw. Geraetekurs), ein Drehen mit der Hand liefe dagegen.
   */
  rotationLocked?: boolean;
  /** Anteil der Kartenhoehe, den das mobile Sheet unten belegt. */
  bottomInset?: number;
  /** Hoehe, die die Suchmaske oben belegt (mobil). */
  topInset?: number;
  className?: string;
}

export function MapView({
  activeStops,
  activeIds = [],
  connection = null,
  layer = "standard",
  onMapClick,
  onMapTap,
  onStopClick,
  onSetStop,
  userLocation = null,
  followUserLocation = false,
  focusPoint = null,
  onCameraChange,
  onPointClick,
  onStopsChange,
  focusZoom = null,
  focusToken = null,
  onFocusDone,
  sheetState = null,
  leftInset = 0,
  lang = "de",
  platformStop = null,
  bearing = 0,
  onBearingChange,
  rotationLocked = false,
  tripStopId = null,
  onStopPopupOpen,
  onMapReady,
  vehicleSlot = null,
  focusedLegIndex = null,
  tripRun = null,
  geofence = null,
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

  /*
    Insets in Refs: die Karte wird einmal gebaut, die Effekte lesen den Stand
    beim Aufruf. Zusaetzlich als Objekt mit den Zahlen — der Einpass-Effekt
    haengt an den Werten, nicht an der Objekt-Identitaet.
  */
  const insetsRef = useRef({
    left: leftInset ?? 0,
    top: topInset ?? 0,
    bottom: bottomInset,
  });
  insetsRef.current = {
    left: leftInset ?? 0,
    top: topInset ?? 0,
    bottom: bottomInset,
  };
  const insets = insetsRef.current;

  /*
    Karte ist beim ersten Render noch nicht da (der Aufbau laeuft in einem
    Effekt). Die Hooks bekommen deshalb `null`, bis die Karte steht — danach
    echte Map (oder `null` beim Abbau). Ohne diesen Zwischenschritt liefe der
    erste Lauf der Dateneffekte ins Leere, und den wiederholte niemand.
    `tick` zwingt nach dem Aufbau genau einen Render (siehe unten).
  */
  const [tick, setTick] = useState(0);
  /** Haltestellen-Popup offen? Fuer die Zurueck-Taste (siehe unten). */
  const [stopPopupOffen, setStopPopupOffen] = useState(false);

  /** Aktuelle Karte fuer den `centerOn`-Rueckruf des Aufbaus. */
  const mapCurrentRef = useRef<ml.Map | null>(null);
  /** Zentraler Kamera-Controller (wird unten erzeugt, sobald die Karte steht). */
  const cameraControllerRef = useRef<CameraController | null>(null);
  /** Letzter Stand der Props — der `load`-Handler des Aufbaus laeuft spaeter. */
  const stateRef = useRef({
    connection,
    tripRun,
    tripStopId,
    activeStops,
    activeIds,
    layer,
  });
  stateRef.current = { connection, tripRun, tripStopId, activeStops, activeIds, layer };

  const instance = useMapInstance(layer, {
    lang,
    onMapReady,
    onBearingChange,
    /*
      Layer beim ERSTEN Laden bauen. `useMapStyleSwitch` baut nur bei einem
      Stilwechsel neu — ohne diesen Lauf existierten die Quellen/Layer bis
      zum ersten Wechsel gar nicht, die Haltestellen blieben weg
      (Regression vom Refactoring, gemeldet 20.11.).
    */
    onLoad: (theMap) => {
      addLayers(theMap, paletteFor(layer));
      settleAppLayers(theMap);
      const { connection: conn, tripRun: runData, tripStopId: stopId } = stateRef.current;
      const boxes = styleStateRef.current;
      boxes.stops.applyStopData(
        stateRef.current.activeStops,
        stateRef.current.activeIds,
        stateRef.current.activeStops,
      );
      boxes.route.apply(conn);
      boxes.route.applyDimming(Boolean(conn) || Boolean(runData));
      boxes.run.apply(runData, stopId, stopCoordsFromRun(runData?.stops, stopId), conn);
      boxes.applyMe();
      boxes.applyGeofence();
    },
    centerOn: (target: CenterOn) => {
      const map = mapCurrentRef.current;
      if (map) centerOnTarget(map, target, insetsRef.current, cameraControllerRef.current);
    },
  });
  const { containerRef, map } = instance;
  mapCurrentRef.current = map;

  /*
    EIN Kamera-Controller pro Karte: alle Hooks melden nur Absichten, der
    Controller wartet auf stabile Raender und fuehrt genau eine Bewegung aus.
  */
  const camera = useMemo(
    () => (map ? createCameraController(map, () => insetsRef.current) : null),
    [map],
  );
  cameraControllerRef.current = camera;
  useEffect(() => () => camera?.dispose(), [camera]);
  useEffect(() => {
    camera?.setInsets({ left: leftInset, top: topInset, bottom: bottomInset });
  }, [camera, leftInset, topInset, bottomInset]);

  /*
    Karte ist beim ersten Render noch nicht da (der Aufbau laeuft in einem
    Effekt). Die Dateneffekte der Hooks warten deshalb zusaetzlich auf
    `ready`: sonst liefe der erste Lauf ins Leere und niemand wiederholte ihn.
    Siehe `useMapDataReady`.
  */
  const stops = useMapStops(map, activeStops, activeIds, {
    onStopsChange,
    lang,
  });

  const popup = useMapPopup(map, t, locale, {
    onSetStop,
    onStopPopupOpen,
    insets,
    onPopupOpenChange: setStopPopupOffen,
  });

  /*
    Zurueck-Taste: das offene Haltestellen-Popup ist eine Ebene wie ein Sheet
    (siehe `lib/backStack.ts`). Es liegt ueber der Karte, ein Zurueck-Tipp
    soll es schliessen — nicht die Auskunft verlassen.
  */
  useBackLayer("karte-haltestelle", stopPopupOffen, popup.close);

  const route = useMapRoute(map, connection, focusedLegIndex, sheetState, {
    layer,
    tripRunActive: Boolean(tripRun),
    insets,
    camera,
    fit: !followUserLocation,
  });

  useMapClick(map, {
    onMapClick,
    onMapTap,
    onStopClick,
    onPointClick,
    popup,
    camera,
  });

  useMapFocus(
    map,
    followUserLocation ? null : focusPoint,
    followUserLocation ? null : focusToken,
    {
      focusZoom,
      onFocusDone,
      insets,
      camera,
    },
  );

  useMapFollow(map, followUserLocation ? userLocation : null, {
    insets,
    camera,
  });

  const me = useMapUserLocation(map, userLocation, t("place.ownLocation"));

  const run = useMapTripRun(map, tripRun, tripStopId, {
    connection,
    insets,
    camera,
    fit: !followUserLocation,
  });

  useMapPlatforms(map, platformStop, { lang });

  const geofenceControl = useMapGeofence(map, geofence);

  /*
    Kartenausrichtung. `rotateTo` animiert nur bei tatsaechlicher Aenderung —
    ein Aufruf mit demselben Wert kostet nichts.

    Zwei Geschwindigkeiten: der Moduswechsel (grosse Drehung) faehrt ruhig in
    300 ms, das Nachfuehren des Geraetekurses (kleine Schritte, bis zu achtmal
    pro Sekunde) in 120 ms. Mit 300 ms haengte die Karte beim Mitdrehen sichtbar
    hinterher.
  */
  useEffect(() => {
    if (!map || bearing == null) return;
    const delta = Math.abs(map.getBearing() - bearing);
    if (delta < 0.5) return;
    map.easeTo({ bearing, duration: delta > 30 ? 300 : 120 });
  }, [map, bearing]);

  /*
    Drehen per Geste sperren: in den Kartenmodi gibt der Modus die Ausrichtung
    vor (Norden bzw. Geraetekurs). `disableRotation` laesst das Zoomen per
    Zwei-Finger-Geste unberuehrt.
  */
  useEffect(() => {
    if (!map) return;
    if (rotationLocked) {
      map.dragRotate.disable();
      map.touchZoomRotate.disableRotation();
      map.keyboard.disableRotation();
      return;
    }
    map.dragRotate.enable();
    map.touchZoomRotate.enableRotation();
    map.keyboard.enableRotation();
  }, [map, rotationLocked]);

  /*
    Stilwechsel: nach `styledata` alles neu aufbauen und die aktuellen Daten
    erneut setzen — sonst ist die Karte nach einem Stilwechsel leer. Die
    Startwerte setzt der `load`-Handler des Aufbaus.
  */
  const styleStateRef = useRef({
    stops,
    route,
    run,
    applyMe: me.apply,
    applyGeofence: geofenceControl.apply,
  });
  styleStateRef.current = {
    stops,
    route,
    run,
    applyMe: me.apply,
    applyGeofence: geofenceControl.apply,
  };
  useMapStyleSwitch(map, layer, lang, (theMap) => {
    const { connection: conn, tripRun: runData, tripStopId: stopId } = stateRef.current;
    const boxes = styleStateRef.current;
    addLayers(theMap, paletteFor(layer));
    // Neu geordnet, weil setStyle die App-Layer wieder hinten anhaengt.
    settleAppLayers(theMap);
    boxes.stops.applyStopData(
      stateRef.current.activeStops,
      stateRef.current.activeIds,
      stateRef.current.activeStops,
    );
    boxes.route.apply(conn);
    // setStyle legt die Layer mit Originalwerten an — Daempfung nachziehen.
    boxes.route.applyDimming(Boolean(conn) || Boolean(runData));
    boxes.run.apply(runData, stopId, stopCoordsFromRun(runData?.stops, stopId), conn);
    /*
      Haltestellen neu setzen — und zwar MIT dem zuletzt geladenen Satz.

      Vorher stand hier nur `map.fire("moveend")`: der Refresh laedt dann zwar
      neu, aber (a) ueber eine API-Antwort bzw. den Zwischenspeicher statt
      sofort, und (b) nur, wenn der Stil schon als geladen gilt. Beim Wechsel
      der Theme-Einstellung (hell -> dunkel -> automatisch) war das Fenster
      zwischen `styledata` und dem naechsten `moveend` sichtbar leer: keine
      Haltestellen, keine Linie (gemeldet 31.10.).

      `stops.drawnRef` haelt den zuletzt gezeichneten Satz — damit steht die
      Karte im selben Moment wieder vollstaendig da, in dem der neue Stil
      greift.
    */
    const drawn = boxes.stops.drawnRef.current;
    boxes.stops.applyStopData(drawn, stateRef.current.activeIds, stateRef.current.activeStops);
    // Der Marker haengt an der Karte, nicht am Stil; beim Neuaufbau fehlt er
    // sonst (der `load`-Handler des Aufbaus laeuft nie wieder).
    boxes.applyMe();
    // Fangbereich-Quelle wurde durch `setStyle` geleert — aktuellen Stand neu setzen.
    boxes.applyGeofence();
  });

  /*
    Die Karte meldet ihren echten Zustand nach draussen.

    Warum der Umweg ueber den Aufrufer und nicht einfach im Effekt gemessen:
    Kamera-Aenderungen laufen in MapLibre als Animation (`easeTo`, `fitRoute`).
    Der Zustand steht erst nach dem `moveend` fest — und ohne diese Rueckmeldung
    konnte niemand pruefen, ob ein Fokus wirklich angekommen ist (gemeldet
    30.10., „wird nicht hingezoonmt").
  */
  /*
    Nachgeholter Render, sobald die Karte steht: der Aufbau laeuft in einem
    Effekt, `instance.map` ist im selben Render noch `null`. Zaehler statt
    `map` im Effekt — so loest der Effekt sich nicht im Kreis aus.
  */
  useEffect(() => {
    if (instance.map) return;
    const timer = window.setTimeout(() => setTick((n) => n + 1), 0);
    return () => window.clearTimeout(timer);
  }, [instance.map, tick]);

  const cameraRef = useRef(onCameraChange);
  cameraRef.current = onCameraChange;
  useEffect(() => {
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
  }, [map]);

  return (
    <div
      ref={containerRef}
      className={className}
      style={
        {
          position: "absolute",
          inset: 0,
          "--map-left-inset": `${leftInset ?? 0}px`,
        } as React.CSSProperties
      }
    >
      {/*
        Fahrzeuge als eigene Schicht auf demselben Kartenobjekt: eigener
        Datenzyklus (5 s), eigene Klick-Handler, eigener Popup-Root. Im
        Aufbau-Effekt dieser Datei hätte jeder Tick den Kartenaufbau berührt.
      */}
      {vehicleSlot}
    </div>
  );
}

/** Rolle eines Halts auf der Karte (Start, unsere Haltestelle, Ziel, Zwischenhalt). */
export type { RunStopRole } from "./runStops";

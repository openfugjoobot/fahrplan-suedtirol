import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import { runStopFeatures, stopCoordsFromRun } from "../runStops";
import { legsToFeatures, parsePathToGeoJson } from "../styles/preview/route";
import { fitRoute, nearestPathIndex, ROUTE_MAX_ZOOM, type CameraInsets } from "../libreCamera";
import type { CameraController } from "../camera/controller";
import { tripRunWindowPoints } from "../tripWindow";
import type { Connection } from "@/domain/connection";
import type { TripRun } from "@/domain/departure";
import {
  SOURCE_TRIP_RUN,
  SOURCE_TRIP_STOPS,
} from "./sources";

/**
 * Zeichnet die Verbindung? Genau eine Stelle entscheidet, wer die Halte-Ebene
 * schreibt — sonst loeschen sich zwei Effekte gegenseitig.
 */
function connectionDrawn(connection: Connection | null): boolean {
  return legsToFeatures(connection).length > 0;
}

export interface UseMapTripRunOptions {
  /** Die gezeigte Verbindung — sie hat Vorrang vor der Fahrt. */
  connection: Connection | null;
  insets: CameraInsets;
  /** Zentraler Kamera-Controller. */
  camera?: CameraController | null;
  /** Fahrspur automatisch einpassen; aus, solange der Standort verfolgt wird. */
  fit?: boolean;
}

export interface MapTripRunControls {
  /** Halte der laufenden Fahrt in die Halte-Ebene schreiben (Stilwechsel). */
  apply: (
    run: TripRun | null,
    stopId: string | null,
    oursCoords: string | null,
    connection: Connection | null,
  ) => void;
}

/**
 * Halte einer laufenden Fahrt in die Halte-Ebene schreiben.
 * Warum hier und nicht in `applyConnection`: eine Verbindung hat Vorrang, ihre
 * Punkte sagen Start, Ziel und Umstieg. Im Abfahrtsmodus gibt es keine
 * Verbindung, dort gehoert die Ebene der Fahrt — mit ALLEN Halten, samt
 * Koordinaten (EFA liefert sie in `stopSeq[].ref.coords`).
 * Nur der Schreibende raeumt: diese Funktion leert die Quelle dann, wenn sie
 * selbst zuletzt geschrieben hat (`runWrittenRef`) und die Fahrt verschwindet.
 * So bleibt nach dem Schliessen der Verbindung nicht der Fahrt-Stand stehen,
 * und eine gezeichnete Verbindung wird nicht durch ein spaetes `null`
 * geloescht.
 */
function writeRunStops(
  map: ml.Map,
  run: TripRun | null,
  stopId: string | null,
  oursCoords: string | null,
  connection: Connection | null,
  written: { current: boolean },
) {
  const src = map.getSource(SOURCE_TRIP_STOPS) as ml.GeoJSONSource | undefined;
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
 * Fahrspur einer laufenden Fahrt: der echte Weg des Fahrzeugs, wie ihn
 * `tripRun.path` liefert (dasselbe "lon,lat"-Format wie eine Etappe).
 */
export function useMapTripRun(
  map: ml.Map | null,
  tripRun: TripRun | null,
  tripStopId: string | null,
  options: UseMapTripRunOptions,
): MapTripRunControls {
  /*
    Laufende Fahrt (Abfahrtsmodus): Sequenz mit Koordinaten, unsere Haltestelle
    als ID und Position. In Refs, weil der Nachsetz-Effekt nach einem
    Stilwechsel den AKTUELLEN Stand braucht, nicht den vom ersten Render.
  */
  const tripStopCoordsRef = useRef<string | null>(null);
  tripStopCoordsRef.current = stopCoordsFromRun(tripRun?.stops, tripStopId);
  /** Hat `writeRunStops` zuletzt die Halte-Ebene geschrieben? Dann raeumt sie. */
  const runWrittenRef = useRef(false);
  const connectionRef = useRef(options.connection);
  connectionRef.current = options.connection;
  const insetsRef = useRef(options.insets);
  insetsRef.current = options.insets;
  const cameraRef = useRef(options.camera);
  cameraRef.current = options.camera;

  /*
    Laufende Fahrt: die Halte der Sequenz in dieselbe Quelle wie die Halte der
    Verbindung. Eine Verbindung hat Vorrang — ihre Halte zeigen Start, Ziel
    und Umstieg; die Sequenz der Fahrt tritt dann zurueck, sonst laegen zwei
    Punktsaetze uebereinander am selben Halt.
  */
  useEffect(() => {
    if (!map || !map.getSource(SOURCE_TRIP_STOPS)) return;
    writeRunStops(
      map,
      tripRun,
      tripStopId,
      stopCoordsFromRun(tripRun?.stops, tripStopId),
      options.connection,
      runWrittenRef,
    );
     
  }, [map, tripRun, tripStopId, options.connection]);

  useEffect(() => {
    if (!map || !map.getSource(SOURCE_TRIP_RUN)) return;
    const path = tripRun?.path ?? null;
    const line = parsePathToGeoJson(path);

    /*
      Am eigenen Halt teilen — dieselbe Aussage wie in der frueheren Kartenfassung:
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

    (map.getSource(SOURCE_TRIP_RUN) as ml.GeoJSONSource | undefined)?.setData?.({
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

      Nicht die ganze Linie: fuer eine Abfahrt zaehlt das Stueck um unsere
      Haltestelle (zwei Halte davor, fuenf danach), nicht die halbe Provinz.
    */
    if (line.length > 1 && !options.connection && options.fit !== false) {
      const windowPoints = tripRunWindowPoints(tripRun, tripStopId);
      if (windowPoints.length > 0) {
        if (cameraRef.current) {
          cameraRef.current.request({
            source: "tripRun",
            kind: "points",
            points: windowPoints,
            zoomCap: ROUTE_MAX_ZOOM,
          });
        } else {
          fitRoute(map, windowPoints, insetsRef.current, ROUTE_MAX_ZOOM);
        }
      }
    }
     
  }, [map, tripRun, tripStopId, options.connection, options.fit]);

  return {
    apply: (run, stopId, oursCoords, connection) => {
      if (!map) return;
      writeRunStops(map, run, stopId, oursCoords, connection, runWrittenRef);
    },
  };
}

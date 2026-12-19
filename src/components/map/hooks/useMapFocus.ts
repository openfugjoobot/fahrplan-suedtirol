import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import { parseCoords } from "@/lib/coords";
import { focusCamera, type CameraInsets } from "../libreCamera";
import type { CameraController } from "../camera/controller";

/** Ziel, das ins sichtbare Feld gerückt werden soll. */
export interface CenterOn {
  lat: number;
  lon: number;
  /** Ohne Angabe bleibt der Zoom. */
  zoom?: number;
}

export interface UseMapFocusOptions {
  /** Ziel-Zoom des Fokus; `null` = Stufe behalten, nur verschieben. */
  focusZoom?: number | null;
  /** Fokus gesetzt: der Aufrufer darf ihn vergessen. */
  onFocusDone?: () => void;
  insets: CameraInsets;
  /** Zentraler Kamera-Controller der Karte. */
  camera?: CameraController | null;
}

/**
 * Zentrieren fuer Aufrufer ausserhalb (Fahrzeugschicht): dieselbe Absicht wie
 * beim Antippen einer Haltestelle — sie geht durch denselben Controller, damit
 * nicht zwei Bewegungen gleichzeitig laufen.
 *
 * Auf der Karte als Feld (`map.centerOn`), weil `__map` ohnehin das
 * Debug-Handle ist — so braucht die Fahrzeugschicht keinen zweiten Kanal.
 */
export function centerOnTarget(
  map: ml.Map,
  target: CenterOn,
  insets: CameraInsets,
  camera?: CameraController | null,
): void {
  if (camera) {
    camera.request({
      source: "focus",
      kind: "point",
      lon: target.lon,
      lat: target.lat,
      zoom: target.zoom ?? null,
    });
    return;
  }
  focusCamera(map, { lon: target.lon, lat: target.lat }, target.zoom ?? map.getZoom(), insets, 350);
}

/**
 * Fokus auf eine Haltestelle oder den eigenen Standort.
 *
 * Der Hook meldet nur die Absicht an den Kamera-Controller. Nachziehen bei
 * Layoutwechseln (Sheet auf/zu) uebernimmt der Controller selbst — und zwar
 * nur, wenn das Ziel wirklich aus dem sichtbaren Streifen faellt.
 */
export function useMapFocus(
  map: ml.Map | null,
  focusPoint: string | null,
  focusToken: string | null | number,
  options: UseMapFocusOptions,
): void {
  /** Zuletzt angewandter Fokus — ein Prop-Update darf ihn nicht wiederholen. */
  const lastFocusRef = useRef<string | null>(null);
  const focusDoneRef = useRef(options.onFocusDone);
  focusDoneRef.current = options.onFocusDone;
  const insetsRef = useRef(options.insets);
  insetsRef.current = options.insets;
  const cameraRef = useRef(options.camera);
  cameraRef.current = options.camera;

  useEffect(() => {
    if (!map) return;
    const coords = parseCoords(focusPoint);
    if (!coords) {
      /*
        Fokus aufgehoben (Route gezeichnet, Felder geleert): den Merker
        loeschen, damit DIESELBE Haltestelle spaeter wieder angefahren wird.
      */
      lastFocusRef.current = null;
      return;
    }

    const key = `${focusToken ?? focusPoint}`;
    if (lastFocusRef.current === key) return;
    lastFocusRef.current = key;

    const zoom =
      typeof options.focusZoom === "number" && options.focusZoom > 0
        ? options.focusZoom
        : null;

    if (cameraRef.current) {
      cameraRef.current.request({
        source: "focus",
        kind: "point",
        lon: coords.lon,
        lat: coords.lat,
        zoom,
      });
    } else {
      // Rueckfallebene fuer Aufrufer/Tests ohne Controller.
      focusCamera(map, { lon: coords.lon, lat: coords.lat }, zoom ?? map.getZoom(), insetsRef.current, 600);
    }

    focusDoneRef.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, focusPoint, focusToken]);
}

import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import { parseCoords } from "@/lib/coords";
import { boxOf, type CameraInsets } from "../libreCamera";
import { fitPadding } from "../fitPadding";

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
}

/**
 * Zentrieren für Aufrufer ausserhalb (Fahrzeugschicht): dieselbe Rechnung
 * wie beim Antippen einer Haltestelle, mit Suchspalte links und Blatt unten.
 *
 * Auf der Karte als Feld (`map.centerOn`), weil `__map` ohnehin das
 * Debug-Handle ist — so braucht die Fahrzeugschicht keinen zweiten Kanal.
 */
export function centerOnTarget(
  map: ml.Map,
  target: CenterOn,
  insets: CameraInsets,
): void {
  /*
    DIESELBE Rechnung wie beim Antippen einer Haltestelle: `boxOf` liefert die
    Karte mit den Rändern, `fitPadding` verschiebt das Ziel ins Feld rechts der
    Suchspalte und über das Blatt. Eine eigene Rechnung lief daneben (Fahrzeug
    halb hinter dem Sheet, gemeldet 12.11.).
  */
  const pad = fitPadding(boxOf(map), insets);
  const box = boxOf(map);
  map.easeTo({
    center: [target.lon, target.lat],
    zoom: target.zoom ?? map.getZoom(),
    duration: 350,
    padding: {
      left: pad.topLeft[0] - 8,
      right: pad.bottomRight[0] - 8,
      top: pad.topLeft[1],
      bottom: Math.max(0, box.height - pad.strip.bottom),
    },
  });
}

/**
 * Fokus: nur wenn keine Verbindung gezeichnet wird (die hat Vorrang und
 * passt sich selbst ein). Der sichtbare Bereich wird um `leftInset`
 * beschnitten — sonst liegt der Punkt hinter dem Detail-Panel, weil MapLibre
 * wie Leaflet auf die volle Containerbreite zentriert.
 *
 * `padding` statt `offset`: MapLibre rechnet es in den `easeTo`-Zielpunkt ein,
 * ein nachtraegliches `panBy` waere ein zweiter Sprung.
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

  useEffect(() => {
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
    const key = `${focusToken ?? focusPoint}`;
    if (lastFocusRef.current === key) return;
    lastFocusRef.current = key;

    const width = map.getCanvas().clientWidth || map.getContainer().clientWidth;
    const left = Math.max(0, Math.min(insetsRef.current.left ?? 0, Math.round(width * 0.6)));
    /*
      `focusZoom` ist optional — die Defaults des Aufrufers (`focusZoom = null`)
      gelten NUR fuer undefinierte Props, nicht fuer ein ausdrueckliches `null`.
      Ohne diesen Vergleich stand hier `null` und `easeTo` sprang still auf
      MapLibres Mindestzoom 0: die Haltestelle schrumpfte auf einen Pixel
      (gemeldet 30.10., „wird nicht auf die Haltestelle gezoomt").

      Warum der Zoom NICHT in `lastFocusRef` steckt: der Effekt laeuft
      absichtlich nur bei `focusPoint`/`focusToken` (siehe unten). Ein Zoom,
      der im Schluessel steht, aber nicht im Dep-Array, wuerde den Wechsel
      schlucken, bis der Punkt sich aendert.
    */
    const zoom =
      typeof options.focusZoom === "number" && options.focusZoom > 0
        ? options.focusZoom
        : map.getZoom();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, focusPoint, focusToken]);
}

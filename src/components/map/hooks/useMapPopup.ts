import { useEffect, useRef } from "react";
import * as ml from "maplibre-gl";

import { mountPopup, stopAtPoint, type PopupHandle } from "../librePopup";
import type { TFunction } from "@/i18n/provider";
import type { Locale } from "@/i18n/config";
import { focusCamera } from "../libreCamera";
import type { MapStop } from "../toMapStops";
import type { CameraInsets } from "../libreCamera";

export interface UseMapPopupOptions {
  /** Haltestelle als Start oder Ziel uebernehmen. */
  onSetStop?: (kind: "start" | "target", stop: MapStop) => void;
  /**
   * Meldet das Oeffnen samt Haltestelle: die Fahrzeugschicht schliesst
   * daraufhin ihres, die Karte zeichnet die Steige dieser Haltestelle.
   */
  onStopPopupOpen?: (stop: MapStop & { lat: number; lon: number }) => void;
  /**
   * Meldet, ob das Haltestellen-Popup offen ist — die Zurueck-Taste schliesst
   * es damit, statt die Seite zu verlassen (siehe `lib/backStack.ts`).
   */
  onPopupOpenChange?: (offen: boolean) => void;
  insets: CameraInsets;
}

export interface MapPopupControls {
  /** Popup fuer eine Haltestelle oeffnen (zentriert vorher in das Feld). */
  openStopPopup: (map: ml.Map, stop: MapStop & { lat: number; lon: number }) => void;
  /**
   * Liegt ein Popup offen? Ein Klick raeumt dann nur ab und setzt keinen
   * Punkt (`true` = behandelt).
   */
  closeIfOpen: () => boolean;
  /** Popup schliessen (Cleanup, Stilwechsel). */
  close: () => void;
  /**
   * Haltestelle unter dem Klick: erst zentrieren, dann das Popup oeffnen
   * (Wunsch 31.10.) — als eigener Schritt, weil der Klick-Handler zuerst
   * den Treffer meldet.
   */
  openAt: (map: ml.Map, stop: MapStop & { lat: number; lon: number }) => void;
}

/**
 * Haltestellen-Popup — DOM-Knoten im Popup mit EINEM React-Root.
 *
 * Aufbau wie in der Leaflet-Variante: ein fester DOM-Knoten im Popup, darin
 * EIN React-Root. Vor dem Oeffnen wird das alte Popup geschlossen — sonst
 * stapeln sich Blasen und der alte Root bleibt im Speicher.
 */
export function useMapPopup(
  map: ml.Map | null,
  t: TFunction,
  locale: Locale,
  options: UseMapPopupOptions,
): MapPopupControls {
  /** Offenes Popup samt React-Root — wird vor dem naechsten ersetzt. */
  const popupRef = useRef<PopupHandle | null>(null);
  const setStopRef = useRef(options.onSetStop);
  setStopRef.current = options.onSetStop;
  const stopPopupOpenRef = useRef(options.onStopPopupOpen);
  stopPopupOpenRef.current = options.onStopPopupOpen;
  const popupOpenChangeRef = useRef(options.onPopupOpenChange);
  popupOpenChangeRef.current = options.onPopupOpenChange;
  /*
    `t` und `locale` in Refs: der Karten-Klick-Handler wird EINMAL registriert
    und darf nicht am alten Sprachstand haengen.
  */
  const tRef = useRef(t);
  tRef.current = t;
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const insetsRef = useRef(options.insets);
  insetsRef.current = options.insets;

  /** Nur einmal aufrufbar, auch wenn MapLibre `close` doppelt meldet. */
  const close = () => {
    popupRef.current?.close();
    popupRef.current = null;
  };

  // Karte weg (Abbau oder Stilwechsel): Popup und Root mitnehmen.
  useEffect(() => {
    if (!map) return;
    return () => {
      popupRef.current?.close();
      popupRef.current = null;
    };
  }, [map]);

  const openStopPopup = (
    targetMap: ml.Map,
    stop: MapStop & { lat: number; lon: number },
  ) => {
    popupRef.current?.close();
    popupRef.current = null;
    stopPopupOpenRef.current?.(stop);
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
      .addTo(targetMap);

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
        popupOpenChangeRef.current?.(false);
      },
    };
    popup.once("close", () => handle.close());
    popupRef.current = handle;
    popupOpenChangeRef.current?.(true);
  };

  const openAt = (targetMap: ml.Map, stop: MapStop & { lat: number; lon: number }) => {
    openStopPopup(targetMap, stop);
  };

  return {
    openStopPopup,
    openAt,
    close,
    closeIfOpen: () => {
      if (!popupRef.current) return false;
      popupRef.current.close();
      popupRef.current = null;
      return true;
    },
  };
}

/**
 * Zentriert einen Halt ins SICHTBARE Feld (Suchspalte links, Blatt unten).
 *
 * Dieselbe Rechnung wie der Fokus (`fitPadding`), damit der Punkt nicht
 * hinter dem Panel landet. Das Popup haengt an der Haltestelle und kann am
 * Bildrand halb aus dem Bild ragen — zentriert man zuerst, steht es immer
 * lesbar (Wunsch 31.10.).
 */
export function centerStop(
  map: ml.Map,
  stop: MapStop & { lat: number; lon: number },
  insets: CameraInsets,
): void {
  /*
    Zoom unangetastet: wer einen Punkt antippt, will ihn nicht ploetzlich
    groesser sehen. Nur verschieben — ueber `focusCamera`, damit der Versatz
    wie ueberall aus `fitPadding` kommt und nicht als MapLibre-`padding` an
    der Karte haengen bleibt (das verschob danach jede weitere Fahrt ein
    zweites Mal, gemessen 07.12.).
  */
  focusCamera(map, { lon: stop.lon, lat: stop.lat }, map.getZoom(), insets, 350);
}

/** Haltestelle unter dem Klick-Punkt (fuer Treiber/Tests nachvollziehbar). */
export { stopAtPoint };

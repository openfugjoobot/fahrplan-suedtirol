"use client";

import { useCallback, useRef, useState } from "react";

/**
 * Eigenen Standort holen, merken, melden.
 * `maximumAge: 0` und `enableHighAccuracy` verhindern, dass der Browser die
 * Position vom Seitenaufruf liefert. Eine laufende Abfrage wird geteilt
 * (parallele Aufrufe laufen auf manchen Geräten in einen Timeout). Ein Fix
 * unter 10 s gilt als frisch; ein alter Standort bleibt Rückfall, die Maske
 * sagt dann, dass es nicht ging. Fokussiert wird nur beim ersten Fix und per
 * Ortungs-Knopf.
 */

/** So lange gilt ein Fix als frisch genug, um ihn wiederzuverwenden. */
export const LOCATION_FRESH_MS = 10_000;

/** Wo der Ort herkommt — bestimmt, welches Feld gefuellt wird. */
export type LocationField = "start" | "target";

export interface Geolocation {
  /** Letzter Standort als `"lon,lat"`; speist den Punkt auf der Karte. */
  myLocation: string | null;
  /** Punkt, auf den die Karte schauen soll (erster Fix oder Ortungs-Knopf). */
  focusMyLocation: string | null;
  /** Frische Ortung gescheitert (Zeitlimit, Berechtigung entzogen). */
  locationError: boolean;
  /** Welches Feld gerade ortet; `null` = keins (der Knopf zeigt den Kreisel). */
  locating: LocationField | null;
  /** Fokuspunkt verbrauchen bzw. wegraeumen — die Karte zieht nicht erneut. */
  clearFocus: () => void;
  /** Karte einmal auf diesen Punkt schicken (ohne neue Ortung). */
  focusOn: (coords: string) => void;
  /**
   * Einen Fix von aussen merken (Start-Effekt ortet selbst): setzt Standort
   * und Zeitstempel, damit der naechste Tipp ihn wiederverwenden darf.
   */
  rememberFix: (coords: string) => void;
  /**
   * Dasselbe in Zahlen — fuer den nativen Standort-Knopf der Karte, der seinen
   * Fix als `{lat, lon}` meldet. Die Koordinatenform (`"lon,lat"`) bleibt hier
   * und wird nicht im Aufrufer nachgebaut.
   */
  rememberFixAt: (lat: number, lon: number) => void;
  /** Ortet, sofern nicht schon eins laeuft; meldet den Standort an `onPick`. */
  locate: (field: LocationField) => Promise<void>;
  /** Frische Position in Zahlen (Kompass, Karte); `null` bei Fehler. */
  refreshLocation: () => Promise<{ lat: number; lon: number } | null>;
  /**
   * Ortung gescheitert, ohne dass wir sie selbst angestossen haben — der
   * native Standort-Knopf meldet seinen Fehler hierher, damit die Maske
   * weiterhin „Standort nicht ermittelbar" sagen kann.
   */
  noteLocationError: () => void;
  /** Nur fuer den Start-Fix des Aufrufers: eine (geteilte) Positionsabfrage. */
  requestPosition: () => Promise<GeolocationPosition | null>;
}

/** `"lon,lat"` mit sechs Nachkommastellen — EFA-Format, wie in `Stop.coords`. */
function coordsOf(position: GeolocationPosition): string {
  return `${position.coords.longitude.toFixed(6)},${position.coords.latitude.toFixed(6)}`;
}

export function useGeolocation({
  onPick,
}: {
  /** Standort ermittelt (auch ein alter Rueckfall): bitte eintragen und suchen. */
  onPick: (field: LocationField, coords: string) => void;
}): Geolocation {
  const [myLocation, setMyLocationState] = useState<string | null>(null);
  /** Derselbe Wert als Ref: `locate` soll stabil bleiben, nicht je Render neu. */
  const myLocationRef = useRef<string | null>(null);
  const setMyLocation = useCallback((coords: string) => {
    myLocationRef.current = coords;
    setMyLocationState(coords);
  }, []);

  const [focusMyLocation, setFocusMyLocation] = useState<string | null>(null);
  const [locationError, setLocationError] = useState(false);
  const [locating, setLocating] = useState<LocationField | null>(null);

  /**
   * Sperre fuer laufende Ortung. Der State taugt dafuer nicht: im async-Rumpf
   * ist er veraltet, und beim Doppeltipp liefen zwei Abfragen.
   */
  const locatingRef = useRef(false);
  /** Geteilte Positionsabfrage (siehe Kopfkommentar). */
  const positionRef = useRef<Promise<GeolocationPosition | null> | null>(null);
  /** Wann `myLocation` ermittelt wurde. */
  const myLocationAtRef = useRef(0);

  const requestPosition = useCallback((): Promise<GeolocationPosition | null> => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      return Promise.resolve(null);
    }
    if (positionRef.current) return positionRef.current;
    const request = new Promise<GeolocationPosition | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => resolve(position),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
      );
    });
    positionRef.current = request;
    void request.finally(() => {
      if (positionRef.current === request) positionRef.current = null;
    });
    return request;
  }, []);

  const clearFocus = useCallback(() => setFocusMyLocation(null), []);
  const focusOn = useCallback((coords: string) => setFocusMyLocation(coords), []);
  const rememberFix = useCallback(
    (coords: string) => {
      setMyLocation(coords);
      myLocationAtRef.current = Date.now();
    },
    [setMyLocation],
  );

  const rememberFixAt = useCallback(
    (lat: number, lon: number) => {
      setMyLocation(`${lon.toFixed(6)},${lat.toFixed(6)}`);
      myLocationAtRef.current = Date.now();
    },
    [setMyLocation],
  );

  /*
    Fehler von aussen: der native Standort-Knopf ortet selbst und meldet nur
    das Ergebnis. `refreshLocation` ist damit nicht mehr der einzige Weg, den
    Fehlerzustand der Maske zu setzen.
  */
  const noteLocationError = useCallback(() => setLocationError(true), []);

  const refreshLocation = useCallback(async (): Promise<{ lat: number; lon: number } | null> => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError(true);
      return null;
    }
    setLocationError(false);
    const position = await requestPosition();
    if (!position) {
      setLocationError(true);
      return null;
    }
    setMyLocation(coordsOf(position));
    myLocationAtRef.current = Date.now();
    return { lat: position.coords.latitude, lon: position.coords.longitude };
  }, [requestPosition, setMyLocation]);

  const locate = useCallback(
    async (field: LocationField) => {
      if (locatingRef.current) return;
      if (typeof navigator === "undefined" || !navigator.geolocation) return;
      locatingRef.current = true;
      setLocating(field);
      try {
        setLocationError(false);
        /*
          Frisch orten, ausser der letzte Fix ist wenige Sekunden alt. Frueher
          wurde ein vorhandenes `myLocation` immer wiederverwendet — seit dem
          Fix beim Start war es damit dauerhaft gesetzt.
        */
        const nowMs = Date.now();
        const lastFixIsFresh =
          Boolean(myLocationRef.current) && nowMs - myLocationAtRef.current < LOCATION_FRESH_MS;
        const position = lastFixIsFresh ? null : await requestPosition();
        const fresh = position ? coordsOf(position) : null;
        /*
          Kein frischer Fix: der letzte bekannte Standort bleibt als Rueckfall
          (Timeout, entzogene Berechtigung). Gibt es auch den nicht, bleibt das
          Formular unveraendert — und die Maske sagt, dass es nicht ging.
        */
        const coords = fresh ?? myLocationRef.current;
        if (!coords) {
          setLocationError(true);
          return;
        }
        if (!fresh && !lastFixIsFresh) setLocationError(true);
        if (fresh) myLocationAtRef.current = nowMs;

        setMyLocation(coords);
        // Karte einmal dorthin ziehen; kein Dauerfolgen.
        setFocusMyLocation(coords);
        onPick(field, coords);
      } finally {
        locatingRef.current = false;
        setLocating(null);
      }
    },
    [onPick, requestPosition, setMyLocation],
  );

  return {
    myLocation,
    focusMyLocation,
    locationError,
    locating,
    clearFocus,
    focusOn,
    rememberFix,
    rememberFixAt,
    locate,
    refreshLocation,
    noteLocationError,
    requestPosition,
  };
}

"use client";

import { useEffect, useState } from "react";
import { useDeviceHeading, type DeviceHeading } from "./useDeviceHeading";
import {
  DEFAULT_MAP_VIEW_MODE,
  mapViewModeSpec,
  nextMapViewMode,
  type MapViewMode,
  type MapViewModeSpec,
} from "@/components/map/mapViewMode";
import { VEHICLES_CHANGE_EVENT, VEHICLES_KEY } from "@/components/shell/AppShell";
import { getStoredItem } from "@/lib/storageKeys";
import type { Layer } from "@/components/map/mapLayer";

/**
 * Die drei Dinge, die die Karte von aussen steuert: welcher Stil, ob
 * Fahrzeuge laufen, und wohin Norden zeigt.
 *
 * Jedes war ein eigener `useState` plus Effekt mitten in `TimetableApp`
 * (2.149 Zeilen). Die Regeln dahinter sind klein, aber sie waren schon
 * Gegenstand von Fehlermeldungen — deshalb stehen sie hier mit Namen und
 * Test statt in einem Komponentenrumpf.
 */

/**
 * Kartenstil folgt dem Modus, laesst aber Satellit in Ruhe.
 *
 * Regel (A): hell → `standard`, dunkel → `contrast`, Satellit bleibt
 * Satellit. Beobachtet wird `data-theme` am `<html>` — das setzt der
 * Schalter in der Kopfzeile, und das Geraet kann es ebenfalls umschalten.
 *
 * Vorher setzte der Effekt IMMER `contrast` oder `standard` und warf damit
 * jede bewusste Satellit-Wahl weg, sobald der Modus wechselte (gemeldet
 * 29.10.). Jetzt wird nur getauscht, wenn der aktuelle Satz ein Theme-Satz
 * ist.
 *
 * Der Startwert kommt aus dem DOM, nicht fest aus `"standard"`:
 * `THEME_BOOT_SCRIPT` setzt `data-theme` vor dem ersten React-Render, sonst
 * baute die Karte sich erst hell auf und wurde dann umgebaut — beim Neuladen
 * im Dunkelmodus blitzte die helle Karte auf (gemeldet 29.10.).
 */
export function useMapLayer(): [Layer, (layer: Layer) => void] {
  const [layer, setLayer] = useState<Layer>(() => {
    if (typeof document === "undefined") return "standard";
    return document.documentElement.dataset.theme === "dark" ? "contrast" : "standard";
  });

  useEffect(() => {
    const apply = () => {
      if (typeof document === "undefined") return;
      const dunkel = document.documentElement.dataset.theme === "dark";
      /*
        Updater statt konstantem Wert: der Effekt laeuft in `[]` und saehe
        sonst den Stand vom ersten Render. Der Updater entscheidet am
        AKTUELLEN Satz.
      */
      setLayer((aktuell) => {
        if (aktuell === "satellite") return aktuell;
        return dunkel ? "contrast" : "standard";
      });
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  return [layer, setLayer];
}

/**
 * Fahrzeugschicht an oder aus.
 *
 * Der Schalter sitzt im Einstellungsmenue von `AppShell`. Statt den Zustand
 * durch drei Komponenten zu reichen, ist die EINE Quelle `localStorage`
 * (ADR 0003): `AppShell` schreibt, hier wird gelesen. `storage` feuert nur in
 * ANDEREN Tabs; im eigenen Tab meldet `AppShell` die Aenderung ueber das
 * `fahrplan:vehicles`-Ereignis.
 */
export function useVehiclesLayer(): boolean {
  const [on, setOn] = useState(false);

  useEffect(() => {
    const lesen = () => setOn(getStoredItem(VEHICLES_KEY) === "1");
    lesen();
    const onStorage = (event: StorageEvent) => {
      if (event.key === VEHICLES_KEY) lesen();
    };
    const onChange = () => lesen();
    window.addEventListener("storage", onStorage);
    window.addEventListener(VEHICLES_CHANGE_EVENT, onChange);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(VEHICLES_CHANGE_EVENT, onChange);
    };
  }, []);

  return on;
}

export interface MapOrientation {
  mode: MapViewMode;
  spec: MapViewModeSpec;
  /**
   * Ausrichtung fuer die Karte: 0 in „Norden oben", der Geraetekurs in „Kurs
   * folgen", `null` in „frei drehen" (dann gehoert sie dem Finger).
   */
  bearing: number | null;
  /** Was die Nadel im Knopf zeigt — in „frei drehen" die gedrehte Karte selbst. */
  displayBearing: number;
  /** Geraetekurs und Erlaubnis — der Kompass braucht beides direkt. */
  heading: DeviceHeading;
  /** Naechster Modus. Aus einer Geste heraus, weil iOS die Erlaubnis so will. */
  toggle: () => void;
  /** Meldet die gedrehte Karte (`rotateend`) — nur fuer die Nadel. */
  onBearingChange: (bearing: number) => void;
}

/**
 * Ausrichtung der Karte — „Norden oben" oder „Kurs folgen".
 *
 * Der Modus ist eine Sitzungseinstellung; die Modalitaet liegt in
 * `components/map/mapViewMode.ts`. Ohne Sensorwert (Desktop, abgelehnte
 * Erlaubnis) bleibt die Karte nach Norden stehen — dieselbe Einschraenkung
 * kennt der Kompass des Begleiters.
 */
export function useMapOrientation(): MapOrientation {
  const [mode, setMode] = useState<MapViewMode>(DEFAULT_MAP_VIEW_MODE);
  const heading = useDeviceHeading();
  /**
   * Ausrichtung, die der Finger eingestellt hat. Nur im Modus „frei drehen"
   * von Belang: dort zeigt die Nadel sonst immer nach oben, obwohl die Karte
   * gedreht ist.
   */
  const [gedreht, setGedreht] = useState(0);

  const toggle = () => {
    const next = nextMapViewMode(mode);
    /*
      „Kurs folgen" braucht den Geraetekurs. Die Abfrage muss aus der Geste
      heraus passieren (iOS), deshalb hier und nicht in einem Effekt.
    */
    if (next === "heading") heading.enable();
    setMode(next);
  };

  const bearing =
    mode === "free" ? null : mode === "heading" ? (heading.heading ?? 0) : 0;

  return {
    mode,
    spec: mapViewModeSpec(mode),
    bearing,
    displayBearing: bearing ?? gedreht,
    heading,
    toggle,
    onBearingChange: setGedreht,
  };
}

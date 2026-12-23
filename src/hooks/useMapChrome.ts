"use client";

import { useEffect, useState } from "react";
import type * as ml from "maplibre-gl";
import { VEHICLES_CHANGE_EVENT, VEHICLES_KEY } from "@/components/shell/AppShell";
import { getStoredItem } from "@/lib/storageKeys";
import type { Layer } from "@/components/map/mapLayer";

/**
 * Die drei Dinge, die die Karte von aussen steuert: welcher Stil, ob
 * Fahrzeuge laufen, und wie sie gedreht ist.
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

/**
 * Drehung der Karte in Grad (0 = Norden oben), nachgefuehrt am Ende jeder
 * Drehung.
 *
 * Der Kompass des Fahrtbegleiters braucht sie als Ersatz, wenn das Geraet
 * keinen Kurs liefert (Desktop, abgelehnte iOS-Erlaubnis): dann zeigt der Ring
 * die Kartenausrichtung. Seit die Karte frei drehbar ist (native Bedienung,
 * 23.12.), ist das der einzige Ort, an dem die Drehung noch gebraucht wird —
 * der frueher eigene Nord-/Kurs-Knopf samt Nadel ist weg.
 *
 * `rotateend` statt `rotate`: die Karte wird bei jedem Fingerzug gedreht, ein
 * Render je Bild waere hier — mitten in `TimetableApp` — zu teuer.
 */
export function useMapBearing(map: ml.Map | null): number {
  const [bearing, setBearing] = useState(0);

  useEffect(() => {
    if (!map) return;
    const melden = () => setBearing(Math.round(map.getBearing()));
    melden();
    map.on("rotateend", melden);
    return () => {
      map.off("rotateend", melden);
    };
  }, [map]);

  return bearing;
}

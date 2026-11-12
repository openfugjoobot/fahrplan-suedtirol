import * as ml from "maplibre-gl";
import { createRoot, type Root } from "react-dom/client";
import { createElement } from "react";

import type { TFunction } from "@/i18n/provider";
import type { Vehicle } from "@/domain/vehicle";
import { VehiclePopupCard } from "./VehiclePopupCard";

/**
 * Popup eines Fahrzeugs — Hülle wie `librePopup` (Haltestellen), nur mit
 * Nachführen.
 *
 * Der Punkt wandert alle 5 s. Ein Popup, das nur einmal gesetzt wird, löst sich
 * vom Bus, sobald der fährt. Deshalb hält das Handle EINEN React-Root und
 * zeichnet beim Update neu — `unmount`/`mount` bei jedem Tick würde die
 * Scroll-Position und den Fokus im Popup verwerfen und den Root-Speicher
 * zumüllen.
 */

export interface VehiclePopupHandle {
  /** Neue Position und Daten, ohne das Popup neu zu bauen. */
  update: (vehicle: Vehicle, stopName?: string | null) => void;
  /** Schließt Popup und React-Root. Mehrfach aufrufbar. */
  close: () => void;
  /**
   * Popup wurde geschlossen — durch `close()` oder von MapLibre selbst
   * (Klick auf die Karte, Stilwechsel). Der Aufrufer setzt dann seine Auswahl
   * zurueck; ohne das blieb ein verwaister "offen"-Zustand zurueck.
   */
  onClose: (callback: () => void) => void;
}

export function openVehiclePopup(
  map: ml.Map,
  vehicle: Vehicle,
  options: {
    label: TFunction;
    stopName: string | null;
  },
): VehiclePopupHandle {
  const el = document.createElement("div");
  el.className = "stop-popup-body";

  const popup = new ml.Popup({
    closeButton: false,
    /*
      Klick auf die Karte schliesst NICHT von selbst: MapLibre raeumte das
      Popup ab, bevor unser Kartenklick die Auswahl zuruecksetzen konnte, und
      hinterliess damit einen "offen"-Zustand ohne Popup. Geschlossen wird nur
      ueber uns (`close()` aus dem Kartenklick).
    */
    closeOnClick: false,
    offset: 14,
    maxWidth: "280px",
    className: "stop-popup",
  })
    .setLngLat([vehicle.lon, vehicle.lat])
    .setDOMContent(el)
    .addTo(map);

  const root: Root = createRoot(el);
  const render = (next: Vehicle, stopName: string | null) => {
    root.render(
      createElement(VehiclePopupCard, {
        vehicle: next,
        stopName,
        label: options.label,
      }),
    );
  };
  render(vehicle, options.stopName);

  let closed = false;
  const closeCallbacks: Array<() => void> = [];
  const handle: VehiclePopupHandle = {
    update: (next, stopName) => {
      if (closed) return;
      popup.setLngLat([next.lon, next.lat]);
      render(next, stopName === undefined ? options.stopName : stopName);
    },
    close: () => {
      if (closed) return;
      closed = true;
      popup.remove();
      root.unmount();
      for (const callback of closeCallbacks.splice(0)) callback();
    },
    onClose: (callback) => {
      if (closed) return;
      closeCallbacks.push(callback);
    },
  };

  // MapLibre schließt das Popup auch selbst (Karte angeklickt, Style neu
  // geladen). Das Abräumen hängt deshalb am `close`-Ereignis, nicht am
  // Aufrufer — sonst bliebe ein Root ohne DOM zurück.
  popup.once("close", () => handle.close());

  return handle;
}

import * as ml from "maplibre-gl";
import { createRoot, type Root } from "react-dom/client";
import { createElement } from "react";

import type { TFunction } from "@/i18n/provider";
import type { Locale } from "@/i18n/config";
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
}

export function openVehiclePopup(
  map: ml.Map,
  vehicle: Vehicle,
  options: {
    label: TFunction;
    locale: Locale;
    stopName: string | null;
  },
): VehiclePopupHandle {
  const el = document.createElement("div");
  el.className = "stop-popup-body";

  const popup = new ml.Popup({
    closeButton: false,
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
        locale: options.locale,
      }),
    );
  };
  render(vehicle, options.stopName);

  let closed = false;
  let current = vehicle;
  const handle: VehiclePopupHandle = {
    update: (next, stopName) => {
      if (closed) return;
      current = next;
      popup.setLngLat([next.lon, next.lat]);
      render(next, stopName === undefined ? options.stopName : stopName);
    },
    close: () => {
      if (closed) return;
      closed = true;
      popup.remove();
      root.unmount();
    },
  };

  // MapLibre schließt das Popup auch selbst (Karte angeklickt, Style neu
  // geladen). Das Abräumen hängt deshalb am `close`-Ereignis, nicht am
  // Aufrufer — sonst bliebe ein Root ohne DOM zurück.
  popup.once("close", () => handle.close());

  return handle;
}

/** Fahrzeug unter dem Klickpunkt (Symbol-Layer der Fahrzeugquelle). */
export function vehicleIdAtPoint(features: Array<{ id?: unknown; properties?: unknown }>):
  | string
  | null {
  for (const feature of features) {
    if (typeof feature.id === "string" && feature.id) return feature.id;
    const props = feature.properties as { id?: unknown } | undefined;
    if (props && typeof props.id === "string" && props.id) return props.id;
  }
  return null;
}

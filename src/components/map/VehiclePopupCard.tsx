"use client";

import type { TFunction } from "@/i18n/provider";
import type { Vehicle } from "@/domain/vehicle";
import { motColor } from "@/components/ui/mot";
import { shortLine } from "@/components/ui/lineLabel";

/**
 * Inhalt des Fahrzeug-Popups — dieselbe Hülle und dieselben Maße wie das
 * Haltestellen-Popup (`StopPopupCard`).
 *
 * Zeigt nur, was der Feed verlässlich liefert: Linie, Ziel, Fahrzeugnummer.
 * Nächster Halt und „am Halt" sind raus (Wunsch 12.11.): der Halt aus dem
 * Fahrzeug-Feed war oft falsch oder sprang, und ein falscher Halt ist
 * schlimmer als keiner.
 *
 * Alle Werte kommen aus den Design-Tokens (`--text-*`, `--space-*`,
 * `--radius-badge`, `--on-line`, `--font-ui`). Keine eigenen Pixel- und
 * Schriftgrößen, keine Tailwind-Utilities: der Inhalt lebt in einem eigenen
 * React-Root, für den Tailwind beim Server-Rendern nichts erzeugt hat.
 */
export function VehiclePopupCard({
  vehicle,
  label,
}: {
  vehicle: Vehicle;
  label: TFunction;
}) {
  return (
    <div className="vehicle-popup">
      <div className="stop-popup__head vehicle-popup__head">
        <span
          className="vehicle-popup__line"
          style={{ background: motColor(vehicle.train ? "train" : "bus") }}
        >
          {shortLine(vehicle.line)}
        </span>
        <p className="vehicle-popup__title">{vehicle.direction || label("map.vehicle")}</p>
      </div>
      <p className="vehicle-popup__number">
        {label("map.vehicleNumber", { number: vehicle.vehicleRef })}
        {vehicle.operator ? ` · ${vehicle.operator}` : ""}
      </p>
    </div>
  );
}

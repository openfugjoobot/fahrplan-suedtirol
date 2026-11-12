"use client";

import type { TFunction } from "@/i18n/provider";
import type { Vehicle } from "@/domain/vehicle";
import { motColor } from "@/components/ui/mot";
import { shortLine } from "@/components/ui/lineLabel";

/**
 * Inhalt des Fahrzeug-Popups — dieselbe Hülle und dieselben Maße wie das
 * Haltestellen-Popup (`StopPopupCard`).
 *
 * Zeigt Linie, Ziel, Fahrzeugnummer, Verspätung und Stand der Meldung.
 * NUR der Halt ist raus (Wunsch 12.11.): der Halt aus dem Fahrzeug-Feed war
 * oft falsch oder sprang, und ein falscher Halt ist schlimmer als keiner.
 * Verspätung und Stand kommen aus demselben Feed und sind belastbar.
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
  const delayMin = vehicle.delaySec == null ? null : Math.round(vehicle.delaySec / 60);
  const recorded = recordedTime(vehicle.recordedAt);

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
      {/*
        Nummer, Verspaetung und Stand buendig unter dem Ziel, nicht unter der
        Linien-Badge (Wunsch 12.11.). Der Einzug steht in `globals.css` und
        zaehlt die Kante des Containers, die Badge-Breite und den Abstand im
        Kopf zusammen — dieselbe Kette, die das Ziel dort platziert.
      */}
      <div className="vehicle-popup__detail">
        <p className="vehicle-popup__number">
          {label("map.vehicleNumber", { number: vehicle.vehicleRef })}
          {vehicle.operator ? ` · ${vehicle.operator}` : ""}
        </p>
        <p className="vehicle-popup__meta">
          {delayMin != null ? (
            <span className={delayMin > 0 ? "vehicle-popup__delay" : "vehicle-popup__ontime"}>
              {delayLabel(delayMin, label)}
            </span>
          ) : (
            <span className="vehicle-popup__muted">{label("map.noRealtime")}</span>
          )}
          {recorded ? (
            <span className="vehicle-popup__muted">
              {label("map.recordedAt", { time: recorded })}
            </span>
          ) : null}
        </p>
      </div>
    </div>
  );
}

/** "+15 min", "-2 min" oder "pünktlich" — Texte aus dem Katalog. */
function delayLabel(minutes: number, label: TFunction): string {
  if (minutes > 0) return label("map.minutesLate", { min: minutes });
  if (minutes < 0) return label("map.minutesEarly", { min: minutes });
  return label("punctuality.punctual");
}

/** ISO-Zeitstempel → "HH:MM" in Europe/Rome (dieselbe Zone wie die Abfahrten). */
function recordedTime(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  try {
    return new Intl.DateTimeFormat("de-DE", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      // Feste Zone: die Fahrplandaten hängen an Europe/Rome, nicht am Gerät.
      timeZone: "Europe/Rome",
    }).format(date);
  } catch {
    return null;
  }
}

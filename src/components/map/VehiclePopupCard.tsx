"use client";

import type { TFunction } from "@/i18n/provider";
import type { Vehicle } from "@/domain/vehicle";
import { Icon } from "@/components/ui/Icon";
import { motColor } from "@/components/ui/mot";
import { shortLine } from "@/components/ui/lineLabel";

/**
 * Inhalt des Fahrzeug-Popups — Hülle und Optik wie `StopPopupCard`
 * (`.stop-popup`, kein Close-Button).
 *
 * Hierarchie (Wunsch 11.11.): Linie und Ziel tragen die Aussage, die
 * Fahrzeugnummer steht klein darunter. **Keine Abfahrtsliste.**
 *
 * Warum Innenabstand und Maße hier als Klassen aus `globals.css` und nicht
 * als Tailwind-Utilities (gemeldet 12.11.): Der Inhalt wird in einem EIGENEN
 * React-Root gerendert, außerhalb der Kartenkomponente — und damit in einem
 * Teil des DOM, für den Tailwind beim Server-Rendern keine Utilities
 * erzeugt hat. Im Popup fielen deshalb Abstände und Schriftgrößen weg, Titel
 * und Nummer liefen ineinander. Die `.stop-popup__*`-Klassen sind statisch im
 * Stylesheet und funktionieren überall.
 */
export function VehiclePopupCard({
  vehicle,
  stopName,
  label,
}: {
  vehicle: Vehicle;
  /** Name des nächsten Halts (aus dem Ref-Lookup); `null` = unbekannt. */
  stopName: string | null;
  label: TFunction;
}) {
  const delayMin = vehicle.delaySec == null ? null : Math.round(vehicle.delaySec / 60);
  const recorded = recordedTime(vehicle.recordedAt);

  return (
    <div className="stop-popup__body vehicle-popup">
      <div className="stop-popup__head">
        <span
          className="vehicle-popup__line"
          style={{ background: motColor(vehicle.train ? "train" : "bus") }}
        >
          {shortLine(vehicle.line)}
        </span>
        <div className="stop-popup__head-text">
          <p className="stop-popup__title vehicle-popup__title">
            {vehicle.direction || label("map.vehicle")}
          </p>
          <p className="stop-popup__place vehicle-popup__number">
            {label("map.vehicleNumber", { number: vehicle.vehicleRef })}
            {vehicle.operator ? <span> · {vehicle.operator}</span> : null}
          </p>
        </div>
      </div>

      <div className="vehicle-popup__meta">
        {delayMin != null ? (
          <span
            className={delayMin > 0 ? "vehicle-popup__delay" : "vehicle-popup__ontime"}
          >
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
      </div>

      {stopName ? (
        <div className="vehicle-popup__stop">
          <Icon name="map-pin" size={13} className="vehicle-popup__pin" />
          <span className="vehicle-popup__stop-text">
            {vehicle.atStop === null ? null : (
              <span className="vehicle-popup__stop-kind">
                {vehicle.atStop ? label("map.atStopNow") : label("map.nextStop")}
              </span>
            )}
            <span className="vehicle-popup__stop-name">{stopName}</span>
          </span>
        </div>
      ) : null}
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
      // "de-DE" nur der Formatierung wegen (HH:MM, 24 h); die Sprache des
      // Textes kommt aus dem Katalog.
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

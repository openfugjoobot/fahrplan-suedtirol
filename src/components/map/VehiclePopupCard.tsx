"use client";

import type { TFunction } from "@/i18n/provider";
import type { Vehicle } from "@/domain/vehicle";
import { LineBadge } from "@/components/ui/LineBadge";

/**
 * Inhalt des Fahrzeug-Popups.
 *
 * Die Linien-Badge ist das ECHTE `LineBadge` aus der Abfahrtsliste, nicht
 * nachgebaut: eine zweite Kopie derselben Badge lief bei Größe, Abstand und
 * Farbton auseinander (gemeldet 12.11. — „sieht nicht aus wie bei den
 * Abfahrten"). Was hier steht, ist genau das, was dort steht.
 *
 * Zeigt Linie, Ziel, Fahrzeugnummer, Verspätung und Stand. NUR der Halt ist
 * raus (Wunsch 12.11.): der Halt aus dem Fahrzeug-Feed war zu oft falsch.
 *
 * Klassen aus `globals.css` statt Tailwind-Utilities: der Inhalt liegt in
 * einem eigenen React-Root, für den Tailwind beim Server-Rendern nichts
 * erzeugt hatte.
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
      <div className="vehicle-popup__head">
        <LineBadge
          line={vehicle.line}
          product=""
          mot={vehicle.train ? "0" : "5"}
          icon
          compact
        />
        <p className="vehicle-popup__title">{vehicle.direction || label("map.vehicle")}</p>
      </div>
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

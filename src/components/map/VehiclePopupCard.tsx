"use client";

import type { TFunction } from "@/i18n/provider";
import type { Vehicle } from "@/domain/vehicle";
import { LineBadge } from "@/components/ui/LineBadge";
import { Icon } from "@/components/ui/Icon";

/**
 * Inhalt des Fahrzeug-Popups.
 *
 * Aufbau wie eine Abfahrtszeile, nicht wie ein Fließtext (Wunsch 12.11.):
 * oben Linie + Ziel in Zeilengröße, darunter eine ruhige Zeile mit
 * Fahrzeugnummer, darunter Verspätung und Stand. Die Linien-Badge ist das
 * echte `LineBadge` in voller Größe — dieselbe, die auch links in der
 * Abfahrtsliste steht; eine kompakte Kopie wirkte dort zu klein daneben.
 *
 * Zeigt kein Halt (Wunsch 12.11.): der Halt aus dem Fahrzeug-Feed war zu oft
 * falsch.
 */
export function VehiclePopupCard({
  vehicle,
  label,
  following = false,
  onToggleFollow,
}: {
  vehicle: Vehicle;
  label: TFunction;
  /** Folgt die Karte gerade diesem Fahrzeug? */
  following?: boolean;
  /** Fehlt der Rückruf, gibt es keinen Knopf (z. B. in Tests ohne Karte). */
  onToggleFollow?: () => void;
}) {
  const delayMin = vehicle.delaySec == null ? null : Math.round(vehicle.delaySec / 60);
  const recorded = recordedTime(vehicle.recordedAt);

  return (
    <div className="vehicle-popup">
      <div className="vehicle-popup__head">
        <LineBadge line={vehicle.line} product="" mot={vehicle.train ? "0" : "5"} icon />
        <p className="vehicle-popup__title">{vehicle.direction || label("map.vehicle")}</p>
      </div>

      <dl className="vehicle-popup__facts">
        <div className="vehicle-popup__fact">
          <dt>{label("map.vehicle")}</dt>
          {/* Nur die Nummer: das Label der Zeile ist schon "Fahrzeug", und
              der Betreiber sagt Fahrgästen nichts (Wunsch 12.11.). */}
          <dd>{vehicle.vehicleRef}</dd>
        </div>
        <div className="vehicle-popup__fact">
          <dt>{label("map.punctuality")}</dt>
          <dd>
            {delayMin != null ? (
              <span className={delayMin > 0 ? "vehicle-popup__delay" : "vehicle-popup__ontime"}>
                {delayLabel(delayMin, label)}
              </span>
            ) : (
              <span className="vehicle-popup__muted">{label("map.noRealtime")}</span>
            )}
          </dd>
        </div>
        {recorded ? (
          <div className="vehicle-popup__fact">
            <dt>{label("map.updated")}</dt>
            <dd className="vehicle-popup__muted">{recorded}</dd>
          </div>
        ) : null}
      </dl>

      {onToggleFollow ? (
        /*
          Eigener Knopf, nicht in der Fakten-Tabelle: „Folgen" ist eine Aktion,
          keine Angabe. Der Zustand steht im Knopf — gedrückt heißt, die Karte
          hält das Fahrzeug in der Mitte (Wunsch 12.11.).
        */
        <button
          type="button"
          onClick={onToggleFollow}
          aria-pressed={following}
          className={following ? "vehicle-popup__follow is-on" : "vehicle-popup__follow"}
        >
          <Icon name={following ? "x" : "locate-fixed"} size={14} />
          {label(following ? "map.followStop" : "map.followStart")}
        </button>
      ) : null}
    </div>
  );
}

/** "+15 min", "-2 min" oder "pünktlich" — Texte aus dem Katalog. */
function delayLabel(minutes: number, label: TFunction): string {
  if (minutes > 0) return label("map.minutesLate", { min: minutes });
  if (minutes < 0) return label("map.minutesEarly", { min: Math.abs(minutes) });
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

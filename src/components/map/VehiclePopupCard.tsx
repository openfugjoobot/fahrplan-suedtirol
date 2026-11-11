"use client";

import type { TFunction } from "@/i18n/provider";
import type { Locale } from "@/i18n/config";
import type { Vehicle } from "@/domain/vehicle";
import { Icon } from "@/components/ui/Icon";
import { motColor } from "@/components/ui/mot";
import { shortLine } from "@/components/ui/lineLabel";
import { localNow } from "@/lib/zone";

/**
 * Inhalt des Fahrzeug-Popups — dieselbe Hülle und Optik wie `StopPopupCard`
 * (`.stop-popup`, 280 px, kein Close-Button).
 *
 * Hierarchie nach Wunsch (11.11.): Linie und Ziel tragen die Aussage,
 * Fahrzeugnummer steht ganz klein darunter. **Keine Abfahrtsliste** — das
 * Popup beschreibt die Fahrt, nicht den Halt.
 *
 * `label` und `locale` kommen herein, weil der Inhalt in einem eigenen
 * `createRoot` außerhalb des Sprach-Baums liegt (wie beim Haltestellen-Popup).
 */
export function VehiclePopupCard({
  vehicle,
  stopName,
  label,
  locale,
}: {
  vehicle: Vehicle;
  /** Name des nächsten Halts (aus dem Ref-Lookup); `null` = unbekannt. */
  stopName: string | null;
  label: TFunction;
  /** Bleibt in der Signatur: Datum/Uhrzeit hängen an Europe/Rome, nicht am Gerät. */
  locale: Locale;
}) {
  const delayMin = vehicle.delaySec == null ? null : Math.round(vehicle.delaySec / 60);
  const recorded = recordedTime(vehicle.recordedAt);

  return (
    <div className="stop-popup__body">
      <div className="stop-popup__head">
        <span
          className="inline-flex h-[22px] min-w-[34px] shrink-0 items-center justify-center rounded-[var(--radius-badge)] px-1.5 text-[13px] font-extrabold text-[var(--on-line)] tabular"
          style={{ background: motColor(vehicle.train ? "train" : "bus") }}
        >
          {shortLine(vehicle.line)}
        </span>
        <div className="stop-popup__head-text">
          <p className="stop-popup__title">{vehicle.direction || label("map.vehicle")}</p>
          {/*
            Fahrzeugnummer klein und gedämpft: sie ordnet das Fahrzeug ein,
            hilft aber beim Lesen des Ziels nicht.
          */}
          <p className="mt-0.5 text-[10px] leading-tight text-[var(--ink-muted)] tabular">
            {label("map.vehicleNumber", { number: vehicle.vehicleRef })}
            {vehicle.operator ? <span> · {vehicle.operator}</span> : null}
          </p>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-tight">
        {delayMin != null ? (
          <span
            className="inline-flex items-center gap-1 font-bold"
            style={
              delayMin > 0
                ? { color: "var(--delay)", background: "var(--delay-soft)" }
                : { color: "var(--ok)" }
            }
          >
            {delayMin > 0 ? `+${delayMin} min` : delayMin < 0 ? `${delayMin} min` : label("punctuality.punctual")}
          </span>
        ) : (
          <span className="text-[var(--ink-muted)]">{label("map.noRealtime")}</span>
        )}
        {recorded ? (
          <span className="text-[var(--ink-muted)] tabular">
            {label("map.recordedAt", { time: recorded })}
          </span>
        ) : null}
      </div>

      {stopName ? (
        <div className="mt-2 flex items-start gap-1.5 text-[12px] leading-tight">
          <Icon name="map-pin" size={13} className="mt-0.5 shrink-0 text-[var(--ink-muted)]" />
          <span className="min-w-0">
            <span className="block text-[11px] text-[var(--ink-muted)]">
              {vehicle.atStop ? label("map.atStopNow") : label("map.nextStop")}
            </span>
            <span className="block truncate font-semibold text-[var(--ink)]">{stopName}</span>
          </span>
        </div>
      ) : null}
    </div>
  );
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

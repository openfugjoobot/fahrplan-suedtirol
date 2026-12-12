"use client";

import { useEffect, useState } from "react";
import type { TFunction } from "@/i18n/provider";
import type { Locale } from "@/i18n/config";
import type { Departure } from "@/domain/departure";
import type { MapStop } from "./toMapStops";
import { motColor, motIcon, motKinds, type MotKind } from "@/components/ui/mot";
import { Icon } from "@/components/ui/Icon";
import { nextDepartures } from "./nextDepartures";
import { DepartureRow } from "@/components/departures/NearbyDepartures";
import type { MessageKey } from "@/i18n/messages";
import { localNow } from "@/lib/zone";
import { departureKey } from "@/lib/departureKey";

/**
 * Inhalt des Haltestellen-Popovers: Kopf (Name, Ort) und darunter die nächsten
 * Abfahrten in DERSELBEN Darstellung wie die Abfahrten-Liste (`DepartureRow`).
 *
 * Als React-Baum statt loser DOM-Knoten: zuvor luden zwei click-Handler plus
 * `popupopen` denselben Pfad, und jede Antwort hängte ihre Zeilen erneut an —
 * dadurch stand im Popover alles doppelt. Ein React-Baum rendert genau einmal
 * und räumt beim Schließen selbst auf. Kein Teilen-Knopf mehr.
 */
/** Deutsche Bezeichnung der Gattungen — für das aria-label der Symbolreihe. */
const MODE_LABEL: Record<MotKind, string> = {
  train: "map.train",
  bus: "map.bus",
  replacement: "map.replacement",
  cableway: "map.cableway",
  walk: "map.walk",
};

export function StopPopupCard({
  stop,
  onPick,
  label,
  locale,
}: {
  stop: MapStop;
  /** Haltestelle als Start/Ziel in die Suchmaske übernehmen. */
  onPick: (kind: "start" | "target") => void;
  /*
    Uebersetzungsfunktion hereingereicht: dieser Popup-Inhalt wird mit einem
    eigenen `createRoot` gerendert und liegt AUSSERHALB des Sprach-Baums — ein
    Hook haette hier keinen Provider.
  */
  label: TFunction;
  /** Sprache fuer die Abfahrten im Popup (der Inhalt liegt ausserhalb des Sprach-Baums). */
  locale: Locale;
}) {
  const hasDepartures = /^\d{3,}$/.test(stop.id);
  const [departures, setDepartures] = useState<Departure[] | null>(null);
  const [error, setError] = useState(false);
  /*
    Nur erkannte Gattungen zeigen. Ein Rückfall auf `motKind` würde bei
    fehlenden oder unbekannten Codes (z. B. 11 = Sonstige) ein Bus-Symbol
    erfinden — lieber gar kein Symbol als ein falsches.
  */
  const kinds = motKinds(stop.mot);

  useEffect(() => {
    if (!hasDepartures) return;
    let cancelled = false;
    (async () => {
      try {
        const now = localNow();
        const query = new URLSearchParams({
          stop: stop.id,
          limit: "6",
          locale,
          date: now.date.replaceAll("-", ""),
          time: now.time.replace(":", ""),
        });
        const response = await fetch(`/api/departures?${query}`);
        if (!response.ok) throw new Error("departures failed");
        const body = (await response.json()) as { departures?: Departure[] };
        const next = nextDepartures(body.departures ?? [], localNow().time, 3);
        if (!cancelled) setDepartures(next);
      } catch {
        if (!cancelled) { setDepartures([]); setError(true); }
      }
    })();
    return () => {
      cancelled = true;
    };
    // `locale` bestimmt die Sprache der Abfrage: nach einem Sprachwechsel
    // sollen die Abfahrten im Popup mitgehen.
  }, [stop.id, hasDepartures, locale]);

  return (
    <div className="stop-popup__body stop-popup__body--departures">
      {/*
        Kopf: Verkehrsmittel links (Bahn, Bus, Seilbahn — Farben wie in Liste
        und Detail), daneben Name und Ort.
      */}
      <div className="stop-popup__head">
        {kinds.length > 0 ? (
          <div
            className="stop-popup__modes"
            role="img"
            aria-label={label("map.modes", { modes: kinds.map((kind) => label(MODE_LABEL[kind] as MessageKey)).join(", ") })}
          >
            {kinds.map((kind) => (
              <span key={kind} style={{ color: motColor(kind) }}>
                <Icon name={motIcon(kind)} size={14} />
              </span>
            ))}
          </div>
        ) : null}
        <div className="stop-popup__head-text">
          <p className="stop-popup__title">{stop.name}</p>
          {stop.place ? <p className="stop-popup__place">{stop.place}</p> : null}
        </div>
      </div>
      {hasDepartures ? (
        departures === null ? (
          <p className="stop-popup__loading" role="status" aria-live="polite">{label("map.departuresHere")}</p>
        ) : departures.length === 0 ? (
          <p className="stop-popup__empty">{label(error ? "departures.error" : "departures.empty")}</p>
        ) : (
          <ul className="stop-popup__deps">
            {departures.map((departure, index) => (
              <DepartureRow
                key={departureKey(departure)}
                departure={departure}
                index={index}
                compact
              />
            ))}
          </ul>
        )
      ) : null}
      <div className="stop-popup__actions">
        <button
          type="button"
          className="stop-popup__btn"
          aria-label={label("map.setAsStart", { name: stop.name })}
          onClick={(event) => {
            // Gehoert dem Popover, nicht der Karte (sonst setzt der
            // Kartenklick einen Kartenpunkt ueber die Auswahl).
            event.stopPropagation();
            onPick("start");
          }}
        >{label("map.start")}</button>
        <button
          type="button"
          className="stop-popup__btn stop-popup__btn--primary"
          aria-label={label("map.setAsTarget", { name: stop.name })}
          onClick={(event) => {
            event.stopPropagation();
            onPick("target");
          }}
        >{label("map.end")}</button>
      </div>
    </div>
  );
}
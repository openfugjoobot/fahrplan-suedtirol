"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Departure } from "@/domain/departure";
import type { Locale } from "@/i18n/config";
import { useT } from "@/i18n/provider";
import { NearbyDepartures } from "@/components/departures/NearbyDepartures";
import { departuresShareUrl } from "@/components/results/shareUrl";
import {
  DEMO_NEARBY_ROWS,
  fetchNearbyDepartures,
  LANDING_NEARBY_COORD,
  LANDING_NEARBY_LIMIT,
  LANDING_NEARBY_RADIUS,
} from "./liveDepartures";

interface Props {
  locale: Locale;
  /** Ziel eines Tipps auf eine Zeile: die Auskunft in dieser Sprache. */
  appHref: string;
  /** Mittelpunkt des Beispielraums; Standard ist Bozen. */
  coord?: string;
  radius?: number;
  /** Takt der Abfrage; im Test klein, im Betrieb 45 s. */
  pollMs?: number;
}

/**
 * Auf der Landing Page stehen die vier nächsten Halte — nicht die ersten vier
 * der Antwort, sondern nach EFA-Entfernung sortiert. So sind am Bahnhof auch
 * Busbahnhof, Südtiroler Straße und Waltherplatz dabei, ohne dass ein weiter
 * entfernter Halt einen nahen verdrängt.
 */
function ersteHalte(departures: Departure[]): Departure[] {
  const gruppen = new Map<string, { distance: number; rows: Departure[] }>();
  for (const departure of departures) {
    const key = departure.stopName ?? "";
    const distance =
      typeof departure.distanceMeters === "number" && Number.isFinite(departure.distanceMeters)
        ? departure.distanceMeters
        : Number.POSITIVE_INFINITY;
    const eintrag = gruppen.get(key);
    if (eintrag) {
      eintrag.rows.push(departure);
      eintrag.distance = Math.min(eintrag.distance, distance);
    } else {
      gruppen.set(key, { distance, rows: [departure] });
    }
  }
  return [...gruppen.values()]
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 4)
    .flatMap((gruppe) => gruppe.rows);
}

/**
 * „In der Nähe" im Hero.
 *
 * Dieselbe Tafel wie beim Start der App: `NearbyDepartures` gruppiert die
 * Abfahrten nach Halt, zeigt Entfernung und Gehminuten und setzt dieselben
 * Trennlinien. Es gibt keine Standortfreigabe auf der Landing Page — der
 * Beispielraum ist Bozen und als solcher im Kopf benannt.
 *
 * Die Abfrage läuft alle `pollMs` und nur bei sichtbarer Seite; scheitert sie,
 * bleiben die letzten Zeilen stehen — beim allerersten Fehlschlag die
 * markierten Beispieldaten.
 */
export function NearbyTicker({
  locale,
  appHref,
  coord = LANDING_NEARBY_COORD,
  radius = LANDING_NEARBY_RADIUS,
  pollMs = 45_000,
}: Props) {
  const t = useT();
  const [zeilen, setZeilen] = useState<Departure[]>([]);
  /** Zeitpunkt der letzten gefüllten Tafel — die Statuszeile zählt selbst. */
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  /*
    Drei ehrliche Zustände: noch nichts geladen, echte Daten (ggf. gerade
    nicht aktualisierbar) oder Beispieldaten. Stehengebliebene echte Zeilen
    heißen nicht „Beispieldaten" — sie sind alt, nicht erfunden.
  */
  const [zustand, setZustand] = useState<"laedt" | "echt" | "beispiel">("laedt");
  const zustandRef = useRef(zustand);
  const [stoerung, setStoerung] = useState(false);

  useEffect(() => {
    zustandRef.current = zustand;
  }, [zustand]);

  const laden = useCallback(async () => {
    try {
      const ergebnis = await fetchNearbyDepartures(coord, radius, locale, LANDING_NEARBY_LIMIT);
      setZeilen(ersteHalte(ergebnis.departures).slice(0, LANDING_NEARBY_LIMIT));
      setZustand("echt");
      setStoerung(false);
      setUpdatedAt(Date.now());
    } catch {
      if (zustandRef.current === "echt") {
        /* Echte Zeilen bleiben stehen — sie sind alt, nicht erfunden. */
        setStoerung(true);
      } else {
        setZeilen((alte) => (alte.length > 0 ? alte : ersteHalte(DEMO_NEARBY_ROWS)));
        setZustand("beispiel");
        setUpdatedAt(Date.now());
      }
    }
  }, [coord, radius, locale]);

  useEffect(() => {
    void laden();
    const takt = setInterval(() => {
      if (document.visibilityState !== "hidden") void laden();
    }, pollMs);
    /* Beim Zurückkommen sofort fragen statt bis zu 45 s alte Daten zeigen. */
    const beiSichtbar = () => {
      if (document.visibilityState === "visible") void laden();
    };
    document.addEventListener("visibilitychange", beiSichtbar);
    return () => {
      clearInterval(takt);
      document.removeEventListener("visibilitychange", beiSichtbar);
    };
  }, [laden, pollMs]);

  /*
    Der Gruppenkopf der App setzt einen Halt als Start. Auf der Landing gibt
    es kein Formular — der Tipp öffnet stattdessen denselben Halt in der
    Auskunft, mit demselben Deep-Link wie ein geteilter Abfahrtslink.
  */
  useEffect(() => {
    const pick = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string; name?: string; lon?: number; lat?: number }>)
        .detail;
      if (!detail?.id || !detail.name || typeof window === "undefined") return;
      const coord =
        typeof detail.lon === "number" && typeof detail.lat === "number"
          ? `${detail.lon},${detail.lat}`
          : undefined;
      window.location.href = departuresShareUrl({
        base: new URL(appHref, window.location.origin).toString(),
        stop: { id: detail.id, name: detail.name, coords: coord },
      });
    };
    document.addEventListener("sta:pick-stop", pick);
    return () => document.removeEventListener("sta:pick-stop", pick);
  }, [appHref]);

  return (
    <section
      className="fp-ticker"
      aria-label={t("landing.tickerAria")}
      data-demo={zustand === "beispiel" || undefined}
    >
      {/*
        Kopf wie im Blatt der App: Titel „In der Nähe", darunter „Abfahrten in
        der Nähe". Kein Beispielhinweis — die Tafel steht für sich.
      */}
      <header className="fp-ticker__head">
        <p className="fp-landing__tickerTitle">{t("results.nearby")}</p>
        <p className="fp-landing__tickerSub">
          {t("results.nearbyTitle", { label: t("results.departures") })}
        </p>
      </header>
      {/*
        Die Tafel der App: dieselbe Statuszeile („vor X s aktualisiert"),
        dieselben Trennlinien, Gruppenköpfe und Zeilen. Ein Tipp führt in die
        Auskunft — auf der Landing gibt es nichts zu öffnen.
      */}
      <div className="fp-ticker__board">
        <NearbyDepartures
          departures={zeilen}
          updatedAt={updatedAt}
          isFetching={zustand === "laedt"}
          autoReload
          onSelect={() => {
            window.location.href = appHref;
          }}
        />
      </div>
      {zustand === "beispiel" ? (
        <p className="fp-ticker__note">
          <span className="fp-ticker__demo">{t("landing.tickerDemo")}</span>
          <span>{t("landing.tickerError")}</span>
        </p>
      ) : stoerung ? (
        <p className="fp-ticker__note">
          <span>{t("landing.tickerError")}</span>
        </p>
      ) : null}
    </section>
  );
}

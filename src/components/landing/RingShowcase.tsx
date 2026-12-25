"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Connection, ConnectionsResult } from "@/domain/connection";
import type { Locale } from "@/i18n/config";
import type { Stop } from "@/domain/stop";
import { useT } from "@/i18n/provider";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { localNow } from "@/lib/zone";
import { RingStage } from "@/components/search/RingStage";
import { shareUrl } from "@/components/results/shareUrl";
import { Icon } from "@/components/ui/Icon";
import { MapPreview } from "./MapPreview";
import { fetchDepartures, RING_DEMO_STOPS } from "./liveDepartures";

type Status = "idle" | "loading" | "ready" | "empty" | "error";

interface Props {
  locale: Locale;
  /** Ziel aller Wege in die Auskunft: die App in dieser Sprache. */
  appHref: string;
}

/**
 * Der Ring als Instrument über der echten Karte.
 * Keine Nachbildung: die Kreise, das Ziehen, der Faden und das Band kommen aus
 * `RingStage` — demselben Baustein, der in der Auskunft die Schnellwahl
 * trägt. Die fünf Halte sind fest, ihre Namen kommen aus EFA (in der Sprache
 * der Seite). Nach dem Ziehen oder Antippen zweier Halte fragt die Bühne
 * dieselbe Verbindungs-API wie die App und zeichnet die erste Verbindung auf
 * der Karte — keine Ergebnisliste darunter.
 */
export function RingShowcase({ locale, appHref }: Props) {
  const t = useT();
  /** Namen aus EFA je Halt — sprachrichtig, nie aus einer eigenen Tabelle. */
  const [namen, setNamen] = useState<Record<string, string>>({});
  const [paar, setPaar] = useState<{ from: Stop; to: Stop } | null>(null);
  /** Nur die aktuelle Verbindung wird gezeichnet — keine Liste darunter. */
  const [verbindung, setVerbindung] = useState<Connection | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  /** Datum und Uhrzeit der laufenden Suche — für den Deep-Link. */
  const [gesucht, setGesucht] = useState<{ date: string; time: string } | null>(null);
  /** Nur die letzte Anfrage darf den Zustand schreiben. */
  const anfrageRef = useRef(0);
  const breit = useMediaQuery("(min-width: 900px)");
  /*
    Die Ringkarte liegt auf dem Desktop über der Karte. Der Kartenausschnitt
    bekommt links so viel Rand, wie die Karte verdeckt — sonst läge die
    Beispielroute hinter dem Ring. Mobil liegt der Ring unter der Karte; dort
    braucht nur der untere Überlapp Platz.
  */
  const fitPadding = useMemo(
    () =>
      breit
        ? { top: 32, right: 32, bottom: 32, left: 470 }
        : { top: 24, right: 24, bottom: 56, left: 24 },
    [breit],
  );

  /*
    Die Namen der fünf Halte kommen aus der Antwort (EFA liefert sie in der
    Sprache der Abfrage) — dieselbe Regel wie in der App, kein eigenes
    Ortsverzeichnis. Solange sie fehlen, steht die Notreserve aus der
    Konstante.
  */
  useEffect(() => {
    let aktuell = true;
    void Promise.allSettled(
      RING_DEMO_STOPS.map((halt) => fetchDepartures(halt.id, locale, 1)),
    ).then((ergebnisse) => {
      if (!aktuell) return;
      const neu: Record<string, string> = {};
      ergebnisse.forEach((ergebnis, i) => {
        const halt = RING_DEMO_STOPS[i];
        if (halt && ergebnis.status === "fulfilled" && ergebnis.value.stop) {
          neu[halt.id] = ergebnis.value.stop;
        }
      });
      setNamen(neu);
    });
    return () => {
      aktuell = false;
    };
  }, [locale]);

  /* Mit EFA-Namen wird der Ort aus dem Präfix gelesen (`RingNode`). */
  const stops = useMemo(
    () =>
      RING_DEMO_STOPS.map((halt) => {
        const apiName = namen[halt.id];
        return apiName ? { ...halt, name: apiName, place: undefined } : halt;
      }),
    [namen],
  );

  const reset = useCallback(() => {
    anfrageRef.current += 1;
    setPaar(null);
    setVerbindung(null);
    setStatus("idle");
    setGesucht(null);
  }, []);

  const suchen = useCallback(
    (from: Stop, to: Stop) => {
      const jetzt = localNow();
      const datum = jetzt.date.replaceAll("-", "");
      const zeit = jetzt.time.replace(":", "");
      const anfrage = ++anfrageRef.current;
      setPaar({ from, to });
      setVerbindung(null);
      setStatus("loading");
      setGesucht({ date: jetzt.date, time: jetzt.time });

      const url =
        `/api/connections?locale=${locale}` +
        `&from=${encodeURIComponent(from.id)}` +
        `&to=${encodeURIComponent(to.id)}` +
        `&date=${datum}&time=${zeit}&source=landing`;

      void fetch(url)
        .then(async (antwort) => {
          if (!antwort.ok) throw new Error(`Verbindungen: HTTP ${antwort.status}`);
          return (await antwort.json()) as ConnectionsResult;
        })
        .then((body) => {
          if (anfrage !== anfrageRef.current) return;
          const aktuelle = body.connections[0] ?? null;
          setVerbindung(aktuelle);
          setStatus(aktuelle ? "ready" : "empty");
        })
        .catch(() => {
          if (anfrage !== anfrageRef.current) return;
          setStatus("error");
        });
    },
    [locale],
  );

  /**
   * Deep-Link in die Auskunft. Koordinaten kommen aus der Antwort (die
   * Demo-Halte selbst tragen keine); fehlen sie, öffnet der Link nur die App.
   */
  const appLink = (auswahl?: Connection): string => {
    if (!paar || !gesucht || typeof window === "undefined") return appHref;
    const erste = auswahl?.legs[0]?.departure ?? null;
    const letzte = auswahl
      ? auswahl.legs[auswahl.legs.length - 1]?.arrival ?? null
      : null;
    const from = { ...paar.from, coords: erste?.coords ?? paar.from.coords };
    const to = { ...paar.to, coords: letzte?.coords ?? paar.to.coords };
    if (!from.coords || !to.coords) return appHref;
    return shareUrl({
      base: new URL(appHref, window.location.origin).toString(),
      from,
      to,
      date: gesucht.date,
      time: gesucht.time,
      arrival: false,
    });
  };

  const oeffneApp = (auswahl?: Connection) => {
    window.location.href = appLink(auswahl);
  };

  const panel = (
    <div className="fp-instrument__panel">
      {paar ? (
        <>
          <div className="fp-instrument__head">
            <p className="fp-instrument__route">
              {t("landing.ringChosen", { from: paar.from.name, to: paar.to.name })}
            </p>
            <button
              type="button"
              className="fp-instrument__reset"
              aria-label={t("landing.ringReset")}
              title={t("landing.ringReset")}
              onClick={reset}
            >
              <Icon name="x" size={16} />
            </button>
          </div>
          <div className="fp-instrument__status" aria-live="polite">
            {status === "loading" ? (
              <p className="fp-instrument__note">{t("landing.connLoading")}</p>
            ) : status === "empty" ? (
              <p className="fp-instrument__note">{t("landing.connEmpty")}</p>
            ) : status === "error" ? (
              <p className="fp-instrument__note">{t("landing.connError")}</p>
            ) : null}
          </div>
          <a className="fp-instrument__app" href={appLink(verbindung ?? undefined)}>
            {t("landing.ringOpenApp")}
            <Icon name="arrow-right" size={15} />
          </a>
        </>
      ) : (
        <p className="fp-instrument__hint">{t("landing.ringHint")}</p>
      )}
    </div>
  );

  return (
    <>
      <div className="fp-instrument">
        <div className="fp-instrument__map">
          {/* Fit mit linker Maske: die Route bleibt neben dem Ring sichtbar. */}
          <MapPreview fitPadding={fitPadding} connection={verbindung} />
        </div>
        {/*
          Der Ring liegt als Blatt über der Karte. Mobil stehen Karte und Ring
          getrennt untereinander; die Karte bleibt die ganze Breite.
        */}
        <div className="fp-instrument__ring">
          <RingStage
            here={null}
            stops={stops}
            canAdd={false}
            compact={false}
            fromId={paar?.from.id ?? null}
            toId={paar?.to.id ?? null}
            fromStop={paar?.from ?? null}
            toStop={paar?.to ?? null}
            onSearch={suchen}
            onDepartures={() => oeffneApp()}
            onLocateHere={() => oeffneApp()}
            onSearchAction={() => oeffneApp()}
            searchHref={appHref}
            removable={false}
            showInfo={false}
            onRemove={() => undefined}
            attract
            footer={panel}
            testId="ring-showcase"
            label={t("landing.ringAria")}
          />
        </div>
      </div>
      <dl className="fp-instrument__notes">
        <div className="fp-instrument__note">
          <dt>{t("landing.ringMapLabel")}</dt>
          <dd>{t("landing.ringMapCaption")}</dd>
        </div>
        <div className="fp-instrument__note">
          <dt>{t("landing.ringPickLabel")}</dt>
          <dd>{t("landing.ringPickCaption")}</dd>
        </div>
      </dl>
    </>
  );
}

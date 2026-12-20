"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Connection } from "@/domain/connection";
import type { Departure, DeparturesResult, TripRun } from "@/domain/departure";
import type { TripStop } from "@/domain/connection";
import {
  clockMinutes,
  companionJourneyStarted,
  initialCompanionState,
  planFromConnection,
  planFromDeparture,
  reduceCompanion,
  type CompanionEvent,
  type CompanionLeg,
  type CompanionPlan,
  type CompanionState,
} from "@/domain/companion";
import { companionText } from "@/lib/companionText";
import { matchesDeparture } from "@/lib/companionMatch";
import {
  clearCompanion,
  readCompanion,
  writeCompanion,
  type StoredCompanion,
} from "@/lib/companionStorage";
import { currentPushEndpoint } from "@/lib/messagePush";
import { recordJourneyPlan } from "@/lib/journeyStorage";
import { arrivalAllowsJourney } from "@/domain/journeyLog";
import { localNow } from "@/lib/zone";
import { useLocale } from "@/i18n/provider";

/** Abstand zwischen zwei Auswertungen, solange die Seite sichtbar ist. */
const POLL_MS = 25_000;

/**
 * Abstand zwischen zwei frischen GPS-Abfragen, solange die Seite sichtbar ist.
 * `watchPosition` liefert je nach Geraet nur sporadisch neue Werte; der Takt
 * holt die Position deshalb regelmaessig aktiv nach (Bewegung auf der Karte).
 */
const POSITION_REFRESH_MS = 5_000;

/**
 * Vor Fahrtbeginn (`before-boarding`) nur ein langsamer Takt, solange das
 * Begleiter-Sheet offen ist: damit der Reducer den Einstieg ueber den
 * Fangradius erkennen kann, ohne die schnelle 5-s-Ortung zu starten.
 */
const PRE_START_POLL_MS = 60_000;
const PRE_START_TIMEOUT_MS = 15_000;

export type CompanionCorrection = "boarded" | "alighted" | "not-boarded";

/** Aktuelle Ortung des Geraets — bleibt im Browser, geht nie an den Server. */
export interface CompanionPosition {
  lat: number;
  lon: number;
  accuracy: number | null;
}

/** Live-Verlauf der aktiven Etappe (nur solange `legIndex` passt). */
export interface CompanionLive {
  legIndex: number;
  run: TripRun;
  platform: string | null;
  cancelled: boolean;
}

export interface CompanionController {
  plan: CompanionPlan | null;
  state: CompanionState | null;
  /** Aktive Etappe (oder die letzte, wenn die Fahrt beendet ist). */
  leg: CompanionLeg | null;
  /** Zuletzt ausgeloestes Ereignis — Text fuer den aktuellen Stand. */
  lastEvent: CompanionEvent | null;
  /** Erste Benachrichtigung dieser Fahrt (loest das einmalige Auto-Oeffnen aus). */
  firstNotification: CompanionEvent | null;
  /** Verlauf und Steig der aktiven Etappe, wie zuletzt abgerufen. */
  live: CompanionLive | null;
  /** Letzte Ortung (nur bei sichtbarer Seite, nur im Browser) — fuer den Geofence. */
  position: CompanionPosition | null;
  /** EFA war beim letzten Versuch nicht erreichbar. */
  error: boolean;
  /** Zeitpunkt der letzten Auswertung (ms) — Counter im Kopf. */
  updatedAt: number | null;
  /** Gerade laeuft eine Auswertung (Symbol dreht sich). */
  isFetching: boolean;
  /** Sofort neu auswerten, ohne auf den 25-s-Takt zu warten. */
  refresh: () => void;
  start: (connection: Connection) => CompanionPlan | null;
  startFromDeparture: (departure: Departure) => CompanionPlan | null;
  stop: () => void;
  correct: (action: CompanionCorrection) => void;
}

async function postJson(url: string, body: unknown, method: "POST" | "PATCH" | "DELETE"): Promise<void> {
  try {
    await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    /* Der naechste Phasenwechsel versucht es erneut. */
  }
}

function clockNow(): number | null {
  return clockMinutes(localNow().time);
}

/**
 * Zustand fuer den Server: ohne die aus der Ortung abgeleiteten Abstaende.
 * Der Server braucht sie nicht, und „die Position bleibt im Gerät" soll auch
 * fuer abgeleitete Werte gelten.
 */
function forServer(state: CompanionState): CompanionState {
  return { ...state, lastFromDistanceM: null, lastToDistanceM: null };
}

/**
 * Fahrtbegleiter im Browser.
 *
 * Der Zustand liegt in `fahrplan:companion`; die Position bleibt im Ref und
 * wird nie gespeichert oder an den Server geschickt. Bei geschlossenem Tab
 * uebernimmt der Server (eigener Minutentakt) — dann ohne Ortung.
 */
export function useCompanion(
  options: { trackPosition?: boolean; preStartTrackPosition?: boolean } = {},
): CompanionController {
  const { trackPosition = true } = options;
  const preStartTrackPosition = options.preStartTrackPosition ?? trackPosition;
  const locale = useLocale();
  const [value, setValue] = useState<StoredCompanion | null>(null);
  const [lastEvent, setLastEvent] = useState<CompanionEvent | null>(null);
  const [firstNotification, setFirstNotification] = useState<CompanionEvent | null>(null);
  const [live, setLive] = useState<CompanionLive | null>(null);
  const [position, setPosition] = useState<CompanionPosition | null>(null);
  const [error, setError] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [isFetching, setIsFetching] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const valueRef = useRef<StoredCompanion | null>(null);
  const localeRef = useRef(locale);
  const positionRef = useRef<{ lat: number; lon: number; accuracy: number | null } | null>(null);
  const serverPhaseRef = useRef<string>("");

  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  useEffect(() => {
    const stored = readCompanion();
    valueRef.current = stored;
    setValue(stored);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (value) writeCompanion(value);
    else clearCompanion();
  }, [value, hydrated]);

  /*
    Nach einem Neustart die Fahrt erneut am Server anmelden: der Eintrag kann
    fehlen (App war zu, Push war aus, Blob aufgeraeumt). POST ist idempotent
    und ueberschreibt den Eintrag am selben Abo-Schluessel.
  */
  useEffect(() => {
    if (!hydrated) return;
    const current = valueRef.current;
    if (!current) return;
    if (current.state.phase === "done" || current.state.phase === "cancelled") return;
    void currentPushEndpoint().then((endpoint) => {
      if (!endpoint) return;
      void postJson(
        "/api/companion",
        {
          endpoint,
          locale: localeRef.current,
          plan: current.plan,
          state: forServer(current.state),
        },
        "POST",
      );
    });
  }, [hydrated]);

  const plan = value?.plan ?? null;
  const state = value?.state ?? null;
  const active = Boolean(plan && state && state.phase !== "done" && state.phase !== "cancelled");
  const started = companionJourneyStarted(state);

  const applyFix = useCallback((result: GeolocationPosition) => {
    const next: CompanionPosition = {
      lat: result.coords.latitude,
      lon: result.coords.longitude,
      accuracy: Number.isFinite(result.coords.accuracy) ? result.coords.accuracy : null,
    };
    positionRef.current = next;
    setPosition(next);
  }, []);
  const clearFix = useCallback(() => {
    positionRef.current = null;
    setPosition(null);
  }, []);

  // --------------------------------------------------------------- Position
  /*
    Vor Fahrtbeginn: langsamer Takt (60 s) + Sofort-Fix, solange das Sheet
    offen und sichtbar ist und der Standort-Schalter an ist. So sieht der
    Reducer, ob man im Fangradius des Einstiegshalts ist und ihn wieder
    verlaesst (`leftStop`). Der Schalter wirkt hier genauso wie unterwegs
    (Wunsch 21.12.) — vorher war die Ortung vor dem Start nicht abschaltbar.
  */
  useEffect(() => {
    if (!active || started || !preStartTrackPosition) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    const geolocation = navigator.geolocation;
    let cancelled = false;
    let polling = false;
    let guard: number | null = null;

    const finish = () => {
      polling = false;
      if (guard != null) {
        window.clearTimeout(guard);
        guard = null;
      }
    };
    const poll = () => {
      if (
        cancelled ||
        polling ||
        document.visibilityState !== "visible"
      ) {
        return;
      }
      polling = true;
      guard = window.setTimeout(finish, PRE_START_TIMEOUT_MS + 1000);
      geolocation.getCurrentPosition(
        (result) => {
          finish();
          if (!cancelled && document.visibilityState === "visible") applyFix(result);
        },
        () => {
          finish();
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: PRE_START_TIMEOUT_MS },
      );
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") poll();
      else clearFix();
    };

    poll();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") poll();
    }, PRE_START_POLL_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      if (guard != null) window.clearTimeout(guard);
      document.removeEventListener("visibilitychange", onVisibility);
      clearFix();
    };
  }, [active, started, preStartTrackPosition, applyFix, clearFix]);

  /*
    Ab Fahrtbeginn: schnelle Ortung (Watch + 5-s-Nachfassen), solange das
    Sheet offen und der Standort-Schalter an ist. Schliesst der Nutzer das
    Sheet, wird sofort beendet; die manuelle Schalterstellung bleibt fuer das
    naechste Oeffnen erhalten.
  */
  useEffect(() => {
    if (!active || !started || !trackPosition) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    const geolocation = navigator.geolocation;
    let watchId: number | null = null;
    let refreshing = false;
    let refreshGuard: number | null = null;

    const begin = () => {
      if (watchId != null || document.visibilityState !== "visible") return;
      watchId = geolocation.watchPosition(
        applyFix,
        clearFix,
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
      );
    };
    const end = () => {
      if (watchId != null) geolocation.clearWatch(watchId);
      watchId = null;
      clearFix();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") begin();
      else end();
    };
    /*
      Regelmaessiges Nachfassen: der Watch allein liefert je nach Geraet erst
      nach vielen Sekunden einen neuen Fix. Der Takt holt eine frische Position
      (maximumAge 0) und uebernimmt sie sofort — fuer Karte, Geofence und Kette.
      Fehler beim Nachfassen loeschen den letzten Stand nicht.
    */
    const refreshPosition = () => {
      if (
        document.visibilityState !== "visible" ||
        watchId == null ||
        refreshing
      ) {
        return;
      }
      refreshing = true;
      const finishRefresh = () => {
        refreshing = false;
        if (refreshGuard != null) {
          window.clearTimeout(refreshGuard);
          refreshGuard = null;
        }
      };
      /*
        Manche Browser rufen bei getCurrentPosition weder Erfolg noch Fehler
        auf. Ohne Wächter bliebe `refreshing` für immer true und der Takt
        würde nie wieder nachfassen.
      */
      refreshGuard = window.setTimeout(finishRefresh, POSITION_REFRESH_MS + 1000);
      geolocation.getCurrentPosition(
        (result) => {
          finishRefresh();
          applyFix(result);
        },
        () => {
          finishRefresh();
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: POSITION_REFRESH_MS },
      );
    };

    begin();
    const timer = window.setInterval(refreshPosition, POSITION_REFRESH_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      if (refreshGuard != null) window.clearTimeout(refreshGuard);
      end();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, started, trackPosition, applyFix, clearFix]);

  // ------------------------------------------------------------ Uebernehmen
  const apply = useCallback((next: StoredCompanion, events: CompanionEvent[]) => {
    /*
      Fahrt im Fahrtenbuch aufnehmen, genau einmal beim Uebergang auf „done".
      Ausfaelle und wiederholte Auswertungen einer schon beendeten Fahrt
      zaehlen nicht (doppelte Plan-Kennungen faengt zusaetzlich die Ablage ab).
      GPS-first: Lag eine Position vor, muss die Ankunft am Zielhalt per
      Geofence/Abstand bestaetigt sein; ohne Ortung gilt die Zeit- oder
      manuelle Ankunft.
    */
    const previous = valueRef.current;
    /*
      Erste Benachrichtigung dieser Fahrt? Ereignisschluessel sind mit der
      Plan-Kennung praefixiert; `noticeKeys` vom Start tragen keinen Praefix.
      Nur dann darf die Vollansicht einmal von selbst aufgehen — ein Neustart
      nach dieser Meldung findet die Schluessel in `state.sent` und oeffnet
      nichts mehr.
    */
    const planPrefix = `${next.plan.id}:`;
    const schonGemeldet = Boolean(
      previous &&
        previous.plan.id === next.plan.id &&
        Object.keys(previous.state.sent ?? {}).some((key) => key.startsWith(planPrefix)),
    );
    if (!schonGemeldet && events.length > 0) {
      setFirstNotification(events[0]);
    }
    if (
      next.state.phase === "done" &&
      !(previous && previous.plan.id === next.plan.id && previous.state.phase === "done") &&
      arrivalAllowsJourney(events)
    ) {
      recordJourneyPlan(next.plan);
    }
    valueRef.current = next;
    setValue(next);
    setError(false);

    if (events.length > 0) {
      setLastEvent(events[events.length - 1]);
      // Meldungen nur mit Berechtigung; der Server pusht parallel.
      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "granted" &&
        typeof navigator !== "undefined" &&
        "serviceWorker" in navigator
      ) {
        const text = companionText(events[events.length - 1], localeRef.current);
        navigator.serviceWorker.ready
          .then((registration) =>
            registration.showNotification(text.title, {
              body: text.body,
              icon: "/icon-any-512.png",
              /* Kleines Statusleisten-Symbol: einfarbig, siehe `public/badge-96.svg`. */
              badge: "/badge-96.png",
              tag: text.tag,
              /*
                Fahrtbegleiter-Ereignisse vibrieren kurz (Android Chrome/
                Firefox). `vibrate` fehlt in `lib.dom`, deshalb der Cast; iOS
                und Desktop ignorieren die Option.
              */
              vibrate: [120, 60, 120],
              data: { url: text.url },
            } as NotificationOptions & { vibrate: number[] }),
          )
          .catch(() => undefined);
      }
    }

    const phase = `${next.state.phase}:${next.state.legIndex}`;
    if (serverPhaseRef.current !== phase) {
      serverPhaseRef.current = phase;
      void currentPushEndpoint().then((endpoint) => {
        if (!endpoint) return;
        void postJson(
          "/api/companion",
          { endpoint, state: forServer(next.state) },
          "PATCH",
        );
      });
    }
  }, []);

  // ------------------------------------------------------------- Auswerten
  const evaluate = useCallback(async () => {
    const current = valueRef.current;
    if (!current) return;
    const leg = current.plan.legs[current.state.legIndex];
    if (!leg) return;

    setIsFetching(true);
    try {
      let run: TripRun | null = null;
      let cancelled = false;
      let platform: string | null = null;

      if (!leg.walk) {
        if (!leg.from.id || !leg.tripKey || !leg.lineStateless) return;

        const params = new URLSearchParams({
          stop: leg.from.id,
          tripKey: leg.tripKey,
          line: leg.lineStateless,
          locale: localeRef.current,
        });
        if (leg.date) params.set("date", leg.date.replaceAll("-", ""));
        if (leg.from.planned) params.set("time", leg.from.planned.replace(":", ""));

        try {
          const response = await fetch(`/api/trip-run?${params.toString()}`);
          if (!response.ok) throw new Error(`trip-run ${response.status}`);
          run = (await response.json()) as TripRun;
        } catch {
          setError(true);
          return;
        }

        if (
          current.state.phase === "before-boarding" ||
          current.state.phase === "waiting-transfer"
        ) {
          try {
            const query = new URLSearchParams({
              stop: leg.from.id,
              limit: "60",
              locale: localeRef.current,
            });
            const response = await fetch(`/api/departures?${query.toString()}`);
            if (response.ok) {
              const departures = (await response.json()) as DeparturesResult;
              const match = departures.departures.find((entry) => matchesDeparture(entry, leg));
              cancelled = match?.cancelled === true;
              platform = match?.platform ?? null;
            }
          } catch {
            /* ohne Abfahrten bleibt die Prognose aus dem Verlauf */
          }
        }

        setLive({ legIndex: current.state.legIndex, run, platform, cancelled });
      } else {
        // Fusswege haben keinen Live-Verlauf — die Planzeiten reichen.
        setLive(null);
      }

      const stops: TripStop[] =
        run?.stops ??
        (leg.stops?.length ? leg.stops : [leg.from, leg.to]).map((stop) => ({
          id: stop.id,
          name: stop.name,
          time: stop.planned ?? null,
          delayMin: null,
          platform: stop.platform ?? null,
          coords: stop.coords,
        }));

      const clockMin = clockNow();
      if (clockMin == null) return;
      const now = Date.now();
      const reduced = reduceCompanion(current.state, current.plan, {
        now,
        clockMin,
        stops,
        position: positionRef.current,
        cancelled,
        platform,
      });
      apply({ plan: current.plan, state: reduced.state }, reduced.events);
    } finally {
      setIsFetching(false);
      setUpdatedAt(Date.now());
    }
  }, [apply]);

  /** Sofort neu auswerten (Knopf im Kopf des Begleiters). */
  const refresh = useCallback(() => {
    void evaluate();
  }, [evaluate]);

  useEffect(() => {
    if (!active) return;
    void evaluate();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void evaluate();
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [active, evaluate]);

  // ---------------------------------------------------------------- Aktionen
  /** Eine neue Fahrt uebernehmen — gemeinsam fuer Verbindung und Abfahrt. */
  const beginPlan = useCallback((nextPlan: CompanionPlan | null): CompanionPlan | null => {
    if (!nextPlan) return null;
    const now = Date.now();
    const nextState = initialCompanionState(nextPlan, now);
    const next: StoredCompanion = { plan: nextPlan, state: nextState };
    valueRef.current = next;
    setValue(next);
    setLastEvent(null);
    setFirstNotification(null);
    setLive(null);
    setError(false);
    serverPhaseRef.current = `${nextState.phase}:${nextState.legIndex}`;
    void currentPushEndpoint().then((endpoint) => {
      if (!endpoint) return;
      void postJson(
        "/api/companion",
        { endpoint, locale: localeRef.current, plan: nextPlan, state: forServer(nextState) },
        "POST",
      );
    });
    return nextPlan;
  }, []);

  const start = useCallback(
    (connection: Connection) =>
      beginPlan(
        planFromConnection(connection, {
          id:
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `plan-${Date.now()}`,
          createdAt: Date.now(),
        }),
      ),
    [beginPlan],
  );

  const startFromDeparture = useCallback(
    (departure: Departure) =>
      beginPlan(
        planFromDeparture(departure, {
          id:
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `plan-${Date.now()}`,
          createdAt: Date.now(),
        }),
      ),
    [beginPlan],
  );

  const stop = useCallback(() => {
    const current = valueRef.current;
    valueRef.current = null;
    setValue(null);
    setLastEvent(null);
    setFirstNotification(null);
    setLive(null);
    setError(false);
    serverPhaseRef.current = "";
    if (!current) return;
    void currentPushEndpoint().then((endpoint) => {
      if (!endpoint) return;
      void postJson(
        "/api/companion",
        { endpoint, planId: current.plan.id },
        "DELETE",
      );
    });
  }, []);

  const correct = useCallback(
    (action: CompanionCorrection) => {
      const current = valueRef.current;
      if (!current) return;
      const clockMin = clockNow();
      if (clockMin == null) return;
      const reduced = reduceCompanion(current.state, current.plan, {
        now: Date.now(),
        clockMin,
        stops: [],
        position: positionRef.current,
        manual: action,
      });
      apply({ plan: current.plan, state: reduced.state }, reduced.events);
    },
    [apply],
  );

  return {
    plan,
    state,
    leg: plan && state ? (plan.legs[state.legIndex] ?? null) : null,
    lastEvent,
    firstNotification,
    live,
    position,
    error,
    updatedAt,
    isFetching,
    refresh,
    start,
    startFromDeparture,
    stop,
    correct,
  };
}

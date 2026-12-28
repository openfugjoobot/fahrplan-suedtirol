import type { DeparturesResult, TripRun } from "@/domain/departure";
import type { TripStop } from "@/domain/connection";
import type { TrafficMessage } from "@/domain/message";
import type { Notice } from "@/domain/notice";
import {
  clockDelta,
  clockMinutes,
  companionLegOver,
  reduceCompanion,
  type CompanionPlan,
  type CompanionState,
} from "@/domain/companion";
import type { Locale } from "@/i18n/config";
import { companionText } from "@/lib/companionText";
import { localNow } from "@/lib/zone";
import type { PushSendResult } from "@/server/push/dispatch";
import { PUSH_PRIORITIES } from "@/server/push/dispatch";
import type { PushStore, PushStoreData, PushSubscriptionRecord } from "@/server/push/store";
import {
  COMPANION_DONE_LINGER_MS,
  COMPANION_RETENTION_MS,
  newLeaseOwner,
  type CompanionStore,
  type StoredCompanion,
} from "./store";

/** Kuerzester Abstand zwischen zwei Auswertungen derselben Fahrt. */
const MIN_EVALUATE_MS = 20_000;

export interface CompanionDeps {
  store: CompanionStore;
  pushStore: PushStore;
  fetchTripRun: (params: {
    stop: string;
    tripKey: string;
    line: string;
    date?: string;
    time?: string;
    locale: Locale;
  }) => Promise<TripRun>;
  fetchDepartures: (stop: string, limit: number, options: { locale: Locale }) => Promise<DeparturesResult>;
  fetchMessages: (locale: Locale) => Promise<TrafficMessage[]>;
  send: (subscription: PushSubscriptionRecord, payload: string) => Promise<PushSendResult>;
  now?: () => number;
  leaseOwner?: () => string;
}

export interface CompanionDispatchResult {
  skipped: boolean;
  evaluated: number;
  sent: number;
  removed: number;
  failed: number;
}

function sameLine(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  return left === right || left.endsWith(` ${right}`) || right.endsWith(` ${left}`);
}

/** Passt die Abfahrt an der Haltestelle zu dieser Etappe? */
function matchesDeparture(
  departure: DeparturesResult["departures"][number],
  leg: CompanionPlan["legs"][number],
): boolean {
  if (!sameLine(departure.line, leg.line)) return false;
  const target = clockMinutes(leg.from.planned);
  const found = clockMinutes(departure.planned);
  if (target == null || found == null) return true;
  return Math.abs(clockDelta(found, target)) <= 20;
}

function noticesFor(leg: CompanionPlan["legs"][number], messages: TrafficMessage[]): Notice[] {
  return messages
    .filter(
      (message) =>
        // Hohe und sehr hohe Meldungen gehen schon als allgemeiner Push raus —
        // hier kaeme dieselbe Nachricht ein zweites Mal an.
        !PUSH_PRIORITIES.has(message.priority) &&
        message.lines.some((line) => sameLine(line, leg.line)),
    )
    .map((message) => ({
      type: message.type,
      title: message.subject || message.title,
      html: message.html,
    }));
}

/** Planhalte einer Etappe als Verlauf — fuer Fusswege ohne Live-Daten. */
function planStops(leg: CompanionPlan["legs"][number]): TripStop[] {
  return (leg.stops?.length ? leg.stops : [leg.from, leg.to]).map((stop) => ({
    id: stop.id,
    name: stop.name,
    time: stop.planned ?? null,
    delayMin: null,
    platform: stop.platform ?? null,
    coords: stop.coords,
  }));
}

function isFinished(state: CompanionState): boolean {
  return state.phase === "done" || state.phase === "cancelled";
}

/**
 * Alle aktiven Fahrtbegleiter pruefen, Ereignisse verschicken, Zustaende
 * fortschreiben.
 * Der Server kennt keine Position: er nimmt den Einstieg nach der Abfahrt an
 * und meldet den Ausstieg aus der EFA-Prognose. Die Ortserkennung passiert im
 * Browser, wo sie hingehoert.
 */
export async function dispatchCompanions(deps: CompanionDeps): Promise<CompanionDispatchResult> {
  const now = (deps.now ?? Date.now)();
  const owner = (deps.leaseOwner ?? newLeaseOwner)();
  const result: CompanionDispatchResult = {
    skipped: false,
    evaluated: 0,
    sent: 0,
    removed: 0,
    failed: 0,
  };

  if (!(await deps.store.acquire(owner, now))) {
    return { ...result, skipped: true };
  }

  try {
    const data = await deps.store.read();
    /*
      Ohne aktive Fahrt wird nichts geschrieben und der Push-Store gar nicht
      erst gelesen. Der Minutentakt kostet so in Redis nur Lesen + Lease,
      statt die Abo-Datenbank jede Minute zu belasten.
    */
    if (Object.keys(data.journeys).length === 0) {
      await deps.store.release(owner);
      return result;
    }
    let pushData: PushStoreData | null = null;
    const deleted = new Set<string>();
    const clock = localNow(new Date(now));
    const clockMin = clockMinutes(clock.time);
    if (clockMin == null) {
      await deps.store.release(owner);
      return result;
    }

    for (const [key, journey] of Object.entries(data.journeys)) {
      // Aufraeumen: nach dem Ziel kurz stehen lassen, sonst hart nach 24 h.
      if (
        now - journey.updatedAt > COMPANION_RETENTION_MS ||
        (isFinished(journey.state) && now - journey.updatedAt > COMPANION_DONE_LINGER_MS)
      ) {
        deleted.add(key);
        delete data.journeys[key];
        result.removed += 1;
        continue;
      }
      const leg = journey.plan.legs[journey.state.legIndex];
      /*
        Plandatum: Eine Fahrt von einem früheren Tag ist vorbei, auch wenn die
        Uhrzeit gerade vor ihrer Abfahrt steht. Solche Einträge werden
        entfernt statt ausgewertet — sonst holt der Minutentakt für einen
        Begleiter von vorgestern weiter EFA-Daten.
      */
      if (leg && companionLegOver(leg, clock.date, clockMin)) {
        deleted.add(key);
        delete data.journeys[key];
        result.removed += 1;
        continue;
      }
      if (now - journey.lastEvaluatedAt < MIN_EVALUATE_MS) continue;
      if (isFinished(journey.state)) {
        journey.lastEvaluatedAt = now;
        continue;
      }

      if (!leg) {
        journey.lastEvaluatedAt = now;
        continue;
      }

      let run: TripRun | null = null;
      let cancelled = false;
      let platform: string | null = null;

      if (!leg.walk) {
        if (!leg.from.id || !leg.tripKey || !leg.lineStateless) {
          journey.lastEvaluatedAt = now;
          continue;
        }
        try {
          run = await deps.fetchTripRun({
            stop: leg.from.id,
            tripKey: leg.tripKey,
            line: leg.lineStateless,
            date: leg.date?.replaceAll("-", ""),
            time: leg.from.planned?.replace(":", ""),
            locale: journey.locale,
          });
        } catch {
          // EFA gerade nicht erreichbar: naechster Lauf versucht es erneut.
          journey.lastEvaluatedAt = now;
          continue;
        }

        if (!isFinished(journey.state)) {
          try {
            const departures = await deps.fetchDepartures(leg.from.id, 60, {
              locale: journey.locale,
            });
            const match = departures.departures.find((entry) => matchesDeparture(entry, leg));
            cancelled = match?.cancelled === true;
            platform = match?.platform ?? null;
          } catch {
            /* ohne Abfahrten bleibt es bei der Prognose aus dem Verlauf */
          }
        }
      }

      const stops = run?.stops ?? planStops(leg);

      let messages: TrafficMessage[] = [];
      try {
        messages = await deps.fetchMessages(journey.locale);
      } catch {
        /* Meldungen sind Beiwerk, der Fahrplan läuft weiter */
      }

      const { state, events } = reduceCompanion(journey.state, journey.plan, {
        now,
        clockMin,
        stops,
        cancelled,
        platform,
        notices: noticesFor(leg, messages),
      });

      /*
        Der Server kann das Ziel auch ohne geoeffnete App erkennen. Dann zaehlt
        fuer die Karenz sein Zeitpunkt, nicht der letzte Kontakt des Geraets.
      */
      const wasFinished = isFinished(journey.state);
      journey.state = state;
      if (!wasFinished && isFinished(state)) journey.updatedAt = now;
      journey.lastEvaluatedAt = now;
      result.evaluated += 1;

      if (events.length === 0) continue;
      pushData ??= await deps.pushStore.read();
      const target = pushData.subscriptions[key];
      if (!target) continue;

      for (const event of events) {
        const text = companionText(event, journey.locale);
        const outcome = await deps.send(
          target,
          JSON.stringify({ title: text.title, body: text.body, url: text.url, tag: text.tag }),
        );
        if (outcome === "ok") result.sent += 1;
        else if (outcome === "error") result.failed += 1;
        else if (outcome === "gone") {
          // Abo ist tot: Begleiter und Abo entfernen, sonst laeuft er ins Leere.
          deleted.add(key);
          delete data.journeys[key];
          result.removed += 1;
          break;
        }
      }
    }

    /*
      Nicht blind den Startstand zurueckschreiben: waehrend der Auswertung kann
      das Geraet eine Fahrt gestartet, korrigiert oder beendet haben. Deshalb
      frisch lesen und je Fahrt zusammenfuehren — geloescht bleibt geloescht,
      neu hinzugekommen bleibt drin, und ein juengerer Gerätestand gewinnt.
    */
    const fresh = await deps.store.read();
    const merged = { ...fresh.journeys };
    for (const [key, journey] of Object.entries(data.journeys)) {
      if (deleted.has(key)) {
        delete merged[key];
        continue;
      }
      const latest = fresh.journeys[key];
      if (!latest) continue;
      merged[key] =
        latest.clientSeenAt > journey.clientSeenAt
          ? latest
          : { ...journey, clientSeenAt: latest.clientSeenAt };
    }
    for (const key of deleted) delete merged[key];
    fresh.journeys = merged;
    fresh.lease = null;
    await deps.store.write(fresh);
    return result;
  } catch (error) {
    await deps.store.release(owner).catch(() => undefined);
    throw error;
  }
}

/** Nur fuer Tests: ein gespeicherter Eintrag mit sinnvollen Vorgaben. */
export function storedCompanion(
  plan: CompanionPlan,
  state: CompanionState,
  overrides: Partial<StoredCompanion> = {},
): StoredCompanion {
  return {
    plan,
    state,
    locale: "de",
    createdAt: 0,
    updatedAt: state.updatedAt,
    clientSeenAt: state.updatedAt,
    lastEvaluatedAt: 0,
    ...overrides,
  };
}

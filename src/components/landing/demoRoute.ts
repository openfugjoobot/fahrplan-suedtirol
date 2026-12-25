import type { Connection } from "@/domain/connection";
import { DRUSUSALLEE_ID } from "./liveDepartures";

/**
 * Beispielverbindung für die Karte auf der Landing Page.
 * Die Landing Page zeigt die echte Karte der Fahrplanauskunft. Damit man
 * sieht, wie eine Verbindung darauf aussieht, wird bei jedem Aufruf EINE
 * Fahrt live berechnet (Bozen Bahnhof → Drususallee) und nur gezeichnet.
 * Nichts ist bedienbar: die Linie ist ein Beispiel, kein Ergebnis.
 * Bewusst kein eigener Zeichenweg: die Antwort von `/api/connections` ist
 * bereits die `Connection` der App. Sie geht unverändert durch dieselben
 * Funktionen (`applyConnection`, `applyDim`) wie eine echte Suche — zwei
 * Bauweisen derselben Sache laufen immer auseinander.
 * Die Aufrufe tragen `source=landing`, damit sie in der Statistik nicht als
 * App-Nutzung erscheinen (ADR 0011).
 */

/**
 * Erste Verbindung der Antwort — oder `null`.
 * Die Antwort ist die Domain-Form (`ConnectionsResult`), `legs[].path` und
 * die Haltestellen-IDs inklusive. Deshalb wird hier nichts mehr umgebaut:
 * früher entstand eine eigene, verschmolzene Demo-Linie, die sich von der
 * App unterschied (keine Fussweg-Punktierung, keine Zwischenhalte).
 */
export function ersteVerbindung(antwort: unknown): Connection | null {
  const verbindungen = (antwort as { connections?: unknown })?.connections;
  if (!Array.isArray(verbindungen)) return null;
  const erste = verbindungen[0] as Connection | undefined;
  if (!erste || !Array.isArray(erste.legs) || erste.legs.length === 0) return null;
  return erste;
}

/**
 * Haltestellen-IDs der Verbindung — die „aktiven" Punkte auf der Karte.
 * Dieselbe Rolle wie die Start/Ziel-IDs der Suche in der Auskunft: nur diese
 * Halte bleiben voll deckend, der Rest wird gedämpft (`applyDim`). Ohne die
 * IDs stünde die Beispielverbindung auf einer Landkarte voller gleich
 * lauter Punkte.
 */
export function halteIds(connection: Connection | null): string[] {
  if (!connection) return [];
  const ids = new Set<string>();
  for (const leg of connection.legs ?? []) {
    if (leg.departure?.id) ids.add(leg.departure.id);
    if (leg.arrival?.id) ids.add(leg.arrival.id);
    for (const stop of leg.intermediateStops ?? []) {
      if (stop.id) ids.add(stop.id);
    }
  }
  return [...ids];
}

/**
 * Haltestellen-ID zur Eingabe.
 * Die Suche sortiert nach Relevanz, aber ein Straßenname mit demselben Wort
 * kann vor der Haltestelle stehen („Bolzano Gericht" liefert zuerst
 * Straßen). Deshalb: wer den Namen exakt trifft, gewinnt; sonst der erste
 * Treffer — und ohne Treffer `null`, dann fällt die Linie weg statt an der
 * falschen Stelle zu starten.
 */
export function ersterTreffer(
  treffer: Array<{ id: string; name: string }>,
  gesucht?: string,
): string | null {
  if (treffer.length === 0) return null;
  const ziel = gesucht?.trim().toLowerCase();
  if (ziel) {
    const exakt = treffer.find((t) => t.name.trim().toLowerCase() === ziel);
    if (exakt) return exakt.id;
    /*
      EFA-Suche versteht Ort + Haltestelle („Bolzano Gericht"), die Haltestelle
      selbst heisst nur „Gericht“. Deshalb auch das letzte Wort pruefen — aber
      nur, wenn es laenger als zwei Zeichen ist („a“ trifft sonst jede Straße).
    */
    const letztes = ziel.split(/\s+/).pop() ?? "";
    if (letztes.length > 2) {
      const nach = treffer.find((t) => t.name.trim().toLowerCase() === letztes);
      if (nach) return nach.id;
    }
  }
  return treffer[0]?.id ?? "";
}

/**
 * Die Beispielstrecke:
 * Bozen Bahnhof → Drususallee.
 * `von`/`nach` sind Namen für den Fall, dass die ID nicht mehr greift.
 * `vonId`/`nachId` sind gepinnt, weil die Suche nach „Drususallee“ die Straße
 * und nicht einen Halt trifft — der Zielpunkt ist bewusst die Straße, ein
 * Halt dieses Namens existiert nicht.
 */
export const DEMO_ROUTE = {
  von: "Bahnhof Bozen",
  vonId: "66000468",
  nach: "Drususallee",
  nachId: DRUSUSALLEE_ID,
} as const;

/**
 * Holt die Beispielverbindung live.
 * Wird bei JEDEM Seitenaufruf neu aufgerufen — keine Cache-Datei, kein
 * festes Bild. Die API cacht nur kurz, damit ein Seitenaufruf nicht jedes
 * Mal drei EFA-Runden kostet.
 * Liefert `null` statt zu werfen: die Landing Page soll ohne Netz ruhig
 * bleiben, nur halt ohne Linie.
 */
export async function demoRouteHolen(locale: string): Promise<Connection | null> {
  try {
    const suche = async (q: string) => {
      const r = await fetch(`/api/stops?q=${encodeURIComponent(q)}&locale=${locale}&source=landing`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!r.ok) return null;
      const body = (await r.json()) as { stops?: Array<{ id: string; name: string }> };
      return ersterTreffer(body.stops ?? [], q);
    };

    /*
      Gepinnte ID schlaegt Suche. Nur wenn sie nichts mehr liefert (Haltestelle
      umgezogen oder umbenannt), wird der Name gesucht — dann lieber die
      richtige Stadt per Namenssuche als gar keine Linie.
    */
    const vonId = DEMO_ROUTE.vonId || (await suche(DEMO_ROUTE.von));
    const nachId = DEMO_ROUTE.nachId || (await suche(DEMO_ROUTE.nach));
    if (!vonId || !nachId) return null;

    /* Uhrzeit in Europe/Rome als YYYYMMDD / HHMM — die API will kein ISO. */
    const teile = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Rome",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const holen = (typ: string) => teile.find((t) => t.type === typ)?.value ?? "";
    const datum = `${holen("year")}${holen("month")}${holen("day")}`;
    const zeit = `${holen("hour")}${holen("minute")}`;

    const antwort = await fetch(
      `/api/connections?from=${encodeURIComponent(vonId)}&to=${encodeURIComponent(nachId)}` +
        `&date=${datum}&time=${zeit}&locale=${locale}&source=landing`,
      { signal: AbortSignal.timeout(12_000) },
    );
    if (!antwort.ok) return null;
    return ersteVerbindung(await antwort.json());
  } catch {
    return null;
  }
}

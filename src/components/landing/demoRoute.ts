/**
 * Beispielverbindung für die Karte auf der Landing Page.
 *
 * Die Landing Page zeigt die echte Karte der Fahrplanauskunft. Damit man
 * sieht, wie eine Verbindung darauf aussieht, wird bei jedem Aufruf EINE
 * Fahrt live berechnet (Bozen Bahnhof → Eurac) und nur gezeichnet.
 * Nichts ist bedienbar: die Linie ist ein Beispiel, kein Ergebnis.
 *
 * Bewusst kein eigener Zeichenweg: die Umformung hier liefert dasselbe
 * GeoJSON wie `legsToFeatures` in der App (das auch `MapView` benutzt), und
 * gezeichnet wird sie mit derselben Farbe je Gattung. Zwei Bauweisen derselben
 * Sache laufen immer auseinander.
 */

/** So viel Geometrie braucht die Karte — nur diese Felder werden gelesen. */
interface Etappe {
  path?: string;
  mot?: string;
  modeType?: string;
  mode?: { type?: string; code?: string };
  code?: string;
}

export interface DemoRouteFeature {
  type: "Feature";
  geometry: { type: "LineString"; coordinates: Array<[number, number]> };
  properties: { kind: string };
}

export interface DemoRoute {
  type: "FeatureCollection";
  features: DemoRouteFeature[];
}

/** EFA-Pfad („lon,lat lon,lat …") → GeoJSON-Koordinaten, kaputte Paare raus. */
function pathToCoords(path: string | undefined): Array<[number, number]> {
  if (!path) return [];
  const out: Array<[number, number]> = [];
  for (const paar of path.trim().split(/\s+/)) {
    const teile = paar.split(",");
    if (teile.length !== 2) continue;
    const lon = Number(teile[0]);
    const lat = Number(teile[1]);
    if (Number.isFinite(lon) && Number.isFinite(lat)) out.push([lon, lat]);
  }
  return out;
}

/**
 * Gattung der Etappe — dieselbe Reihenfolge wie in der App:
 * Ersatzbus-Code 17 vor `mode.type` vor `motType`. Die Werte sind die
 * Schlüssel, die `legColors` in eine Farbe übersetzt.
 */
function gattung(etappe: Etappe): string {
  const code = etappe.code ?? etappe.mode?.code;
  const typ = String(etappe.modeType ?? etappe.mode?.type ?? "");
  const mot = String(etappe.mot ?? "").toLowerCase();
  if (code === "17" || mot === "replacement") return "replacement";
  if (mot === "train" || typ === "5" || typ === "6") return "train";
  if (mot === "cableway" || typ === "4") return "cableway";
  if (mot === "walk" || typ === "98" || typ === "99") return "walk";
  return "bus";
}

/**
 * Erste Verbindung der Antwort als EINE Linie.
 *
 * Mehrere Etappen (Bus + Umstieg + Bus) kommen in einen einzigen LineString:
 * als getrennte Features zeichnete MapLibre harte Enden mitten auf der Karte,
 * und die Umrandung sähe an jedem Umstieg aus wie ein Absatz.
 */
export function toDemoRoute(antwort: unknown): DemoRoute | null {
  const verbindungen = (antwort as { connections?: unknown })?.connections;
  if (!Array.isArray(verbindungen) || verbindungen.length === 0) return null;

  const legs = (verbindungen[0] as { legs?: unknown })?.legs;
  if (!Array.isArray(legs) || legs.length === 0) return null;

  const coords: Array<[number, number]> = [];
  const kinds: string[] = [];
  for (const roh of legs) {
    const etappe = roh as Etappe;
    const teil = pathToCoords(etappe.path);
    if (teil.length < 2) continue;
    /* Letzter Punkt der vorigen Etappe nicht doppeln. */
    const letzter = coords[coords.length - 1];
    const erster = teil[0];
    const anschluss =
      letzter && erster && letzter[0] === erster[0] && letzter[1] === erster[1]
        ? teil.slice(1)
        : teil;
    coords.push(...anschluss);
    kinds.push(gattung(etappe));
  }

  if (coords.length < 2) return null;

  /*
    Farbe richtet sich nach der Hauptetappe: die längste Linie bestimmt, wie
    der Weg aussieht. Bei einer reinen Busverbindung ist das schlicht „bus";
    bei Bus + Bahn wäre jedes Feature-Farbfeld geraten.
  */
  const kind = kinds.includes("train") ? "train" : kinds[0] ?? "bus";

  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "LineString", coordinates: coords },
        properties: { kind },
      },
    ],
  };
}

/**
 * Haltestellen-ID zur Eingabe.
 *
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
 * Die Beispielstrecke (Wunsch 12.11.; Ziel zuletzt: Bozen Feuerwehr):
 * Bozen Bahnhof → Feuerwehr Bozen.
 *
 * `von`/`nach` sind Namen für den Fall, dass die ID nicht mehr greift.
 * `vonId`/`nachId` sind gepinnt, weil die Suche nach einem so kurzen Namen
 * wie „Feuerwehr" landesweit Dutzende Haltestellen kennt (Ahornach, Eppan,
 * Kohlern …) und Platz 1 je nach Datenstand wechselt. Die ID gehört zur
 * Haltestelle in BOZEN; der Name daneben macht sie im Code lesbar.
 */
export const DEMO_ROUTE = {
  von: "Bahnhof Bozen",
  vonId: "66000468",
  nach: "Feuerwehr",
  nachId: "66002202",
} as const;

/**
 * Holt die Beispielverbindung live und gibt ihre Linie zurück.
 *
 * Wird bei JEDEM Seitenaufruf neu aufgerufen — keine Cache-Datei, kein
 * festes Bild. Die API cacht nur kurz, damit ein Seitenaufruf nicht jedes
 * Mal drei EFA-Runden kostet.
 *
 * Liefert `null` statt zu werfen: die Landing Page soll ohne Netz ruhig
 * bleiben, nur halt ohne Linie.
 */
export async function demoRouteHolen(locale: string): Promise<DemoRoute | null> {
  try {
    const suche = async (q: string) => {
      const r = await fetch(`/api/stops?q=${encodeURIComponent(q)}&locale=${locale}`, {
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
        `&date=${datum}&time=${zeit}&locale=${locale}`,
      { signal: AbortSignal.timeout(12_000) },
    );
    if (!antwort.ok) return null;
    return toDemoRoute(await antwort.json());
  } catch {
    return null;
  }
}

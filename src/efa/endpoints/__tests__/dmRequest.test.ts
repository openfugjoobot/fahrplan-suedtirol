import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { COORD_UPSTREAM_LIMIT, fetchDepartures } from "../dmRequest";

/*
  Die Umkreissuche fragt EFA nach den Abfahrten aller Halte im Umkreis. Drei
  Dinge sind dabei empfindlich:

  - `depType=STOPEVENTS` ließ EFA im JSON-Format nur die Haltefolge EINER
    Fahrt zurückgeben. Am 25.12. standen auf der Landing Page deshalb zwölf
    Zeilen der Linie 14 statt des Linienmix' rings um den Bahnhof Bozen; die
    XML-Antwort auf dieselbe Anfrage war vollständig.
  - `includeCompleteStopSeq=1` muss bleiben, sonst fehlt der Fahrzeugverlauf
    (`prevStopSeq`/`onwardStopSeq`) an den Zeilen.
  - Das `limit` entscheidet, welche Halte überhaupt in der Antwort stehen:
    EFA verteilt es über die Halte und lässt einen Halt ganz weg, wenn sein
    Block nicht mehr hineinpasst. Deshalb immer `COORD_UPSTREAM_LIMIT` und
    erst nach dem Tagesfilter kürzen.
*/
afterEach(() => vi.unstubAllGlobals());

function antwort() {
  return new Response(JSON.stringify({ departureList: [] }), { status: 200 });
}

describe("fetchDepartures (Umkreis)", () => {
  it("fragt den Umkreis ohne depType ab und behält den Fahrzeugverlauf", async () => {
    // Signatur mit URL: der Test liest den Aufruf unten aus.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const fetchMock = vi.fn(async (_url: string) => antwort());
    vi.stubGlobal("fetch", fetchMock);

    await fetchDepartures("", 12, {
      coord: "11.358386,46.496637",
      language: "de",
    });

    const aufruf = String(fetchMock.mock.calls[0][0]);
    expect(aufruf).toContain("type_dm=coord");
    expect(aufruf).toContain("includeCompleteStopSeq=1");
    expect(aufruf).not.toContain("depType");
    // EFA erwartet die Koordinate mit Doppelpunkt, nicht mit Komma.
    expect(decodeURIComponent(aufruf)).toContain("name_dm=11.358386:46.496637:WGS84");
    // Nicht das Wunsch-Limit, sondern die hohe Grenze: sonst fehlen Halte.
    expect(aufruf).toContain(`limit=${COORD_UPSTREAM_LIMIT}`);
  });

  it("behält alle Halte der Umkreisantwort (limit=60 reichte nicht)", async () => {
    /*
      Gemessen am 28.12. an "11.2817104,46.316671" (Vill): mit limit=60
      antwortete EFA nur mit "Vill, Obervill" (42 Zeilen); Cavalesestraße (28)
      und Altersheim (14) kamen erst ab 84 mit. Die Fixture ist die
      Bozen-Antwort mit zehn Halten.
    */
    const fixture = JSON.parse(
      await readFile(resolve(import.meta.dirname, "../../__fixtures__/dm.coord.json"), "utf8"),
    ) as unknown;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify(fixture), { status: 200 })),
    );

    const ergebnis = await fetchDepartures("", 60, {
      coord: "11.3548,46.4983",
      language: "de",
      date: "20261021",
    });

    const halte = new Set(ergebnis.departures.map((departure) => departure.stopName));
    expect(halte.size).toBe(10);
    // Der Use-Case kürzt; hier bleibt die Antwort vollständig.
    expect(ergebnis.departures).toHaveLength(40);
  });

  it("fragt eine Haltestelle weiterhin als stop ab", async () => {
    // Signatur mit URL: der Test liest den Aufruf unten aus.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const fetchMock = vi.fn(async (_url: string) => antwort());
    vi.stubGlobal("fetch", fetchMock);

    await fetchDepartures("66000468", 12, { language: "de" });

    const aufruf = String(fetchMock.mock.calls[0][0]);
    expect(aufruf).toContain("type_dm=stop");
    expect(aufruf).toContain("name_dm=66000468");
    expect(aufruf).not.toContain("depType");
  });

  it("fragt bei limit=1 zwei Zeilen an und kürzt danach", async () => {
    /*
      EFA liefert mit `limit=1` eine leere Liste (gemessen 25.12.): Der
      Landing-Ring fragt mit 1 nur nach dem Haltestellennamen und bekam so
      nie einen — im Dashboard standen danach blanke Haltestellen-IDs.
    */
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            departureList: [
              {
                stopName: "Bozen, Waltherplatz",
                dateTime: { year: "2026", month: "12", day: "25", hour: "15", minute: "0" },
                servingLine: { name: "Bus", number: "1", product: "Bus" },
              },
              {
                stopName: "Bozen, Waltherplatz",
                dateTime: { year: "2026", month: "12", day: "25", hour: "15", minute: "2" },
                servingLine: { name: "Bus", number: "2", product: "Bus" },
              },
            ],
          }),
          { status: 200 },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    // Datum mitgeben: `mapDepartures` behaelt nur Zeilen des angefragten Tages,
    // sonst haengt der Test am Kalender (am 26.12. waren die Zeilen von
    // gestern und die Erwartung schlug fehl).
    const ergebnis = await fetchDepartures("66002084", 1, { language: "de", date: "20261225" });

    const aufruf = String(fetchMock.mock.calls[0][0]);
    expect(aufruf).toContain("limit=2");
    expect(ergebnis.stop).toBe("Bozen, Waltherplatz");
    expect(ergebnis.departures).toHaveLength(1);
  });
});

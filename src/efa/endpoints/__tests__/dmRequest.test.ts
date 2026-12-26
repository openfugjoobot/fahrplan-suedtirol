import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchDepartures } from "../dmRequest";

/*
  Die Umkreissuche fragt EFA nach den Abfahrten aller Halte im Radius. Zwei
  Dinge sind dabei empfindlich:

  - `depType=STOPEVENTS` ließ EFA im JSON-Format nur die Haltefolge EINER
    Fahrt zurückgeben. Am 25.12. standen auf der Landing Page deshalb zwölf
    Zeilen der Linie 14 statt des Linienmix' rings um den Bahnhof Bozen; die
    XML-Antwort auf dieselbe Anfrage war vollständig.
  - `includeCompleteStopSeq=1` muss bleiben, sonst fehlt der Fahrzeugverlauf
    (`prevStopSeq`/`onwardStopSeq`) an den Zeilen.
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
      radius: 500,
      language: "de",
    });

    const aufruf = String(fetchMock.mock.calls[0][0]);
    expect(aufruf).toContain("type_dm=coord");
    expect(aufruf).toContain("includeCompleteStopSeq=1");
    expect(aufruf).not.toContain("depType");
    // EFA erwartet die Koordinate mit Doppelpunkt, nicht mit Komma.
    expect(decodeURIComponent(aufruf)).toContain("name_dm=11.358386:46.496637:WGS84");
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

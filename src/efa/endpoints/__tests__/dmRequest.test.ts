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
});

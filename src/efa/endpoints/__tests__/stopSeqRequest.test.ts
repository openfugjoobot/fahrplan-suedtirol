import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchTripRun } from "../stopSeqRequest";

afterEach(() => vi.unstubAllGlobals());

const leereAntwort = () =>
  new Response(JSON.stringify({ stopSeqCoords: { params: { stopSeq: [], mode: {} }, coords: { path: "" } } }), {
    status: 200,
  });

describe("fetchTripRun", () => {
  it("fragt die GANZE Fahrt ab (tStOTType=ALL)", async () => {
    /*
      Mit NEXT schneidet EFA Halteliste UND Fahrspur an der uebergebenen
      Haltestelle ab — dann fehlt genau der schon gefahrene Teil (auf der Karte
      der graue). Am 25.10. an R 17157 nachgemessen: NEXT ab Bozen 11 Halte /
      825 Spurpunkte, ALL 19 Halte / 2528 Spurpunkte ab dem Brenner.
    */
    // Signatur mit URL-Parameter: der Test liest den Aufruf spaeter aus.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const fetchMock = vi.fn(async (_url: string) => leereAntwort());
    vi.stubGlobal("fetch", fetchMock);
    await fetchTripRun({
      stop: "66001092",
      tripKey: "72",
      line: "apb:03102:T:H:26a",
      date: "20261025",
      time: "1640",
    });
    const aufruf = String(fetchMock.mock.calls[0][0]);
    expect(aufruf).toContain("XML_STOPSEQCOORD_REQUEST");
    expect(aufruf).toContain("tStOTType=ALL");
    expect(aufruf).toContain("tripCode=72");
    expect(aufruf).toContain("stop=66001092");
    // Die Fahrtkennung ist Pflicht — ohne sie liefert EFA eine leere Liste.
    expect(aufruf).toContain("date=20261025");
  });

  it("meldet einen Fehler als Ausnahme, damit die Ansicht auf den Ausschnitt zurückfällt", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("fetch failed");
      }),
    );
    await expect(
      fetchTripRun({ stop: "66001092", tripKey: "72", line: "apb:03102:T:H:26a" }),
    ).rejects.toBeTruthy();
  });
});

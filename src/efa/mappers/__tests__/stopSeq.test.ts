import { describe, it, expect } from "vitest";
import { mapTripRun } from "../stopSeq";

/** Ausschnitt einer echten STOPSEQCOORD-Antwort (gekürzt). */
const antwort = {
  stopSeqCoords: {
    params: {
      stopSeq: [
        {
          name: "Bozen, Funivia del Renon",
          place: "Bozen",
          platformName: "",
          ref: { id: "66002098", coords: "11.362994,46.499206", depDateTime: "20261025 15:57", depDelay: "0", depValid: "0" },
        },
        {
          name: "Bozen, Bahnhof Bozen",
          place: "Bozen",
          platformName: "C",
          ref: {
            id: "66000468",
            coords: "11.357737,46.496696",
            arrDateTime: "20261025 15:59",
            arrDelay: "1",
            arrValid: "1",
            depDateTime: "20261025 15:59",
            depDelay: "1",
            depValid: "1",
          },
        },
        {
          name: "Kaltern, Rottenburger Platz",
          place: "Kaltern",
          platformName: "",
          ref: { id: "66000762", coords: "11.243589,46.413340", arrDateTime: "20261025 16:29", arrDelay: "1", arrValid: "1" },
        },
      ],
      mode: { name: "Bus 131", destination: "Kaltern", diva: { tripCode: "220" } },
    },
    coords: { path: "11.362994,46.499206 11.357737,46.496696 11.243589,46.413340" },
  },
};

describe("mapTripRun", () => {
  it("liest alle Halte mit ID, Zeit, Verspätung und Koordinaten", () => {
    const run = mapTripRun(antwort);
    expect(run.stops).toHaveLength(3);
    expect(run.stops[0]).toMatchObject({ id: "66002098", name: "Bozen, Funivia del Renon", time: "15:57" });
    // Keine Prognose -> null, nicht 0 (0 hiesse „puenktlich").
    expect(run.stops[0].delayMin).toBeNull();
    expect(run.stops[1]).toMatchObject({ id: "66000468", time: "15:59", delayMin: 1, coords: "11.357737,46.496696" });
    // Endhalt: nur Ankunft, kein Abfahrtsstempel.
    expect(run.stops[2]).toMatchObject({ name: "Kaltern, Rottenburger Platz", time: "16:29", delayMin: 1 });
  });

  it("liest Linienziel, Linienname und die Fahrspur", () => {
    const run = mapTripRun(antwort);
    expect(run.destination).toBe("Kaltern");
    expect(run.lineName).toBe("Bus 131");
    expect(run.path?.split(" ")).toHaveLength(3);
  });

  it("bleibt bei leerer Antwort bei einer leeren Liste statt zu werfen", () => {
    // Ohne gültigen tripCode liefert EFA genau das.
    const run = mapTripRun({ stopSeqCoords: { params: { stopSeq: [], mode: { name: "Bus 131" } }, coords: { path: "" } } });
    expect(run.stops).toHaveLength(0);
    expect(run.path).toBeNull();
    expect(run.lineName).toBe("Bus 131");
  });
});

import { describe, it, expect } from "vitest";
import { parseSequenceStop } from "../tripStop";

/** Halt mit den Feldern, die EFA im Verlauf liefert. */
const halt = (ref: Record<string, unknown>) => ({
  name: "Bozen, Diazstraße",
  place: "Bozen",
  platformName: "",
  ref,
});

describe("parseSequenceStop — Verspätungen", () => {
  it("liest eine echte Verspätung", () => {
    const stop = parseSequenceStop(
      halt({ depDateTime: "20261025 16:06", depDelay: "3", depValid: "1" }),
    );
    expect(stop?.time).toBe("16:06");
    expect(stop?.delayMin).toBe(3);
  });

  it("wertet EFAs Kennzahl -9999 als „keine Prognose“, nicht als Verspätung", () => {
    /*
      Am 25.10. live gesehen: einzelne Halte kommen mit depDelay=-9999 und
      depValid=1 — in der Liste stand dann „-9999" als Verspätung.
    */
    const stop = parseSequenceStop(
      halt({ depDateTime: "20261025 16:06", depDelay: "-9999", depValid: "1" }),
    );
    expect(stop?.delayMin).toBeNull();
    expect(stop?.time).toBe("16:06");
  });

  it("lässt kleine Verfrühungen (negative Minuten) stehen", () => {
    const stop = parseSequenceStop(
      halt({ arrDateTime: "20261025 16:06", arrDelay: "-2", arrValid: "1" }),
    );
    expect(stop?.delayMin).toBe(-2);
  });

  it("bleibt bei fehlender Prognose bei null", () => {
    const stop = parseSequenceStop(
      halt({ depDateTime: "20261025 16:06", depDelay: "0", depValid: "0" }),
    );
    expect(stop?.delayMin).toBeNull();
  });
});

describe("parseSequenceStop — uebersprungene Halte", () => {
  it("markiert NO_CALL_AT_STOP als uebersprungen", () => {
    // Live gesehen 18.12. (Auer, Heide): depDelay -9999, depValid 1.
    const stop = parseSequenceStop({
      ...halt({ depDateTime: "20261218 19:14", depDelay: "-9999", depValid: "1" }),
      realtimeStatus: "NO_CALL_AT_STOP",
    });
    expect(stop?.skipped).toBe(true);
    expect(stop?.delayMin).toBeNull();
  });

  it("laesst normale Halte unmarkiert", () => {
    const stop = parseSequenceStop(
      halt({ depDateTime: "20261218 19:14", depDelay: "2", depValid: "1" }),
    );
    expect(stop?.skipped).toBeUndefined();
  });
});

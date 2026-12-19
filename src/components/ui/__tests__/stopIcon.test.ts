import { describe, expect, test } from "vitest";
import { stopIcon } from "../stopIcon";

describe("stopIcon", () => {
  test("Haltestelle zeigt das Verkehrsmittel, Adresse das Haus, Strasse das Schild", () => {
    expect(stopIcon({ kind: "stop", modes: "5" })).toBe("bus");
    expect(stopIcon({ kind: "stop", modes: "0" })).toBe("train-front");
    expect(stopIcon({ kind: "address", modes: undefined })).toBe("house");
    expect(stopIcon({ kind: "street", modes: undefined })).toBe("signpost");
    expect(stopIcon({ kind: "poi", modes: undefined })).toBe("star");
    expect(stopIcon({ kind: "location", modes: undefined })).toBe("locate-fixed");
  });

  test("aeltere Favoriten ohne kind werden aus der EFA-ID abgeleitet", () => {
    expect(
      stopIcon({
        id: "streetID:28:1:22021029:-1:Hauptplatz:Neumarkt",
        name: "Neumarkt, Hauptplatz 1",
      }),
    ).toBe("house");
    expect(
      stopIcon({
        id: "streetID:67::22021060:-1:Hauptplatz:Auer",
        name: "Auer, Hauptplatz",
      }),
    ).toBe("signpost");
    // Auch wenn alte Staende faelschlich `stop` trugen, gewinnt die Adress-ID.
    expect(
      stopIcon({
        kind: "stop",
        id: "streetID:28:1",
        name: "Neumarkt, Hauptplatz 1",
      }),
    ).toBe("house");
    expect(stopIcon({ id: "66000468", name: "Bahnhof Bozen", modes: "5" })).toBe("bus");
  });
});

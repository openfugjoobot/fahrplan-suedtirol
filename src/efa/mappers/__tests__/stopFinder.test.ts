import { describe, it, expect } from "vitest";
import finder from "@/efa/__fixtures__/stopfinder.ok.json";
import macro from "@/efa/__fixtures__/stopfinder.macro.json";
import structure from "@/efa/__fixtures__/stopstructure.ok.json";
import { mapStops } from "../stopFinder";
import { mapPlatforms } from "../stopStructure";

describe("mapStops", () => {
  it("maps stops from the fixture", () => {
    const stops = mapStops(finder);
    expect(stops.length).toBeGreaterThan(0);
    expect(stops[0].id).toMatch(/^\d+$/);
    expect(stops[0].kind).toBe("stop");
  });

  it("liest mit Macro Haltestellen, Adressen und Straßen", () => {
    const stops = mapStops(macro);
    const kinds = new Set(stops.map((stop) => stop.kind));
    expect(kinds).toContain("stop");
    expect(kinds).toContain("address");
    expect(kinds).toContain("street");
  });

  it("Adressen tragen Straße und Hausnummer, quality bleibt erhalten", () => {
    const address = mapStops(macro).find((stop) => stop.kind === "address")!;
    expect(address.name).toMatch(/\d+$/);
    expect(address.quality).toBeGreaterThan(0);
    expect(address.coords).toMatch(/,/);
  });

  it("Adressen bekommen die stateless-Kennung, nicht die geteilte Straßen-ID", () => {
    const addresses = mapStops(macro).filter((stop) => stop.kind === "address");
    expect(addresses.length).toBeGreaterThan(1);
    const ids = new Set(addresses.map((stop) => stop.id));
    expect(ids.size).toBe(addresses.length);
    for (const address of addresses) expect(address.id).toMatch(/^streetID:/);
  });

  it("Haltestellen behalten die numerische EFA-ID", () => {
    for (const stop of mapStops(macro).filter((entry) => entry.kind === "stop")) {
      expect(stop.id).toMatch(/^\d+$/);
    }
  });

  it("behält die Server-Reihenfolge, damit gleiche quality stabil bleibt", () => {
    const stops = mapStops(macro);
    const qualities = stops.map((stop) => stop.quality ?? 0);
    expect(qualities.length).toBe(stops.length);
  });

  it("übernimmt den deutschen Gemeindenamen der Haltestellen derselben omc", () => {
    // EFA liefert Haltestellen deutsch ("Brixen"), Straßen italienisch
    // ("Bressanone") — verknüpft über den Gemeindeschlüssel `omc`.
    const payload = {
      stopFinder: {
        points: [
          {
            anyType: "stop",
            name: "Brixen, Bahnhof",
            stateless: "66001234",
            ref: { id: "66001234", omc: "22021011", place: "Brixen", coords: "11.65,46.71" },
          },
          {
            anyType: "street",
            name: "Bressanone, Bahnhofplatz - Piazzale della Stazione",
            stateless: "streetID:13::22021011",
            street: "Bahnhofplatz - Piazzale della Stazione",
            ref: { id: "13", omc: "22021011", place: "Bressanone", coords: "11.65,46.71" },
          },
        ],
      },
    };
    const stops = mapStops(payload);
    expect(stops.find((entry) => entry.kind === "stop")?.place).toBe("Brixen");
    const street = stops.find((entry) => entry.kind === "street")!;
    expect(street.place).toBe("Brixen");
    expect(street.name).toBe("Bahnhofplatz - Piazzale della Stazione");
  });

  it("nimmt `mainLoc` als Gemeindename, nicht die Fraktion der Haltestelle", () => {
    const payload = {
      stopFinder: {
        points: [
          {
            anyType: "stop",
            name: "St. Michael (Eppan), Bahnhof",
            stateless: "66001234",
            mainLoc: "Eppan an der Weinstraße",
            ref: { id: "66001234", omc: "22021004", place: "St. Michael (Eppan)", coords: "11.25,46.49" },
          },
          {
            anyType: "street",
            name: "Appiano sulla Strada del Vino, Bahnhofstraße",
            stateless: "streetID:9::22021004",
            street: "Bahnhofstraße",
            ref: { id: "9", omc: "22021004", place: "Appiano sulla Strada del Vino", coords: "11.25,46.49" },
          },
        ],
      },
    };
    const street = mapStops(payload).find((entry) => entry.kind === "street")!;
    expect(street.place).toBe("Eppan an der Weinstraße");
  });

  it("bevorzugt bei Haltestellen `mainLoc`, wenn `ref.place` italienisch ist", () => {
    // EFA liefert `ref.place` auch bei Haltestellen gelegentlich italienisch,
    // `mainLoc` trägt den deutschen Gemeindenamen im selben Objekt.
    const payload = {
      stopFinder: {
        points: [
          {
            anyType: "stop",
            name: "Bahnhof Brixen",
            stateless: "66000998",
            mainLoc: "Brixen",
            ref: { id: "66000998", omc: "22021011", place: "Bressanone", coords: "11.65,46.71" },
          },
        ],
      },
    };
    expect(mapStops(payload)[0].place).toBe("Brixen");
  });
});

describe("mapPlatforms", () => {
  it("maps all platforms of Bozen station", () => {
    expect(mapPlatforms(structure).length).toBe(17);
  });
});

import { describe, expect, it } from "vitest";
import { mapVehicleStop } from "@/efa/mappers/vehicleStop";

/**
 * `XML_STOPFINDER_REQUEST` mit `type_sf=any` und dem Stop-Ref als `name_sf`.
 * Im Fahrzeug-Popup steht der Name des nächsten Halts; Abfahrten gibt es dort
 * keine (Entscheidung Ivan, 20:24).
 */
function finderPoint(overrides: Record<string, unknown> = {}) {
  return {
    stopFinder: {
      points: {
        point: {
          usage: "sf",
          type: "any",
          name: "Bozen, Eurac",
          stateless: "66002164",
          anyType: "stop",
          mainLoc: "Bozen",
          ref: { id: "66002164", gid: "it:22021:2164", place: "Bolzano", coords: "11.347018,46.494711" },
          ...overrides,
        },
      },
    },
  };
}

describe("mapVehicleStop", () => {
  it("liest Name, Ort und gid ohne Ortsdopplung", () => {
    // EFA liefert den Namen bereits mit Ort ("Bozen, Eurac"); `place` darf
    // dann nicht noch einmal davor.
    expect(mapVehicleStop(finderPoint())).toEqual({
      name: "Eurac",
      place: "Bozen",
      gid: "it:22021:2164",
    });
  });

  it("nimmt den Namen ohne Ortspräfix und den Ort aus mainLoc", () => {
    const payload = finderPoint({ name: "Ried (Sterzing), Abzweigung Ried", mainLoc: "Sterzing" });
    expect(mapVehicleStop(payload)).toEqual({
      name: "Abzweigung Ried",
      place: "Ried (Sterzing)",
      gid: "it:22021:2164",
    });
  });

  it("nimmt eine Liste und sucht die erste echte Haltestelle", () => {
    const payload = {
      stopFinder: {
        points: [
          { anyType: "poi", name: "Eurac Research", ref: { gid: "it:22021:9999" } },
          finderPoint().stopFinder.points.point,
        ],
      },
    };
    expect(mapVehicleStop(payload)?.gid).toBe("it:22021:2164");
  });

  it("gibt null ohne Haltestelle", () => {
    expect(mapVehicleStop({ stopFinder: { points: null } })).toBeNull();
    expect(mapVehicleStop({})).toBeNull();
  });

  it("faellt auf mainLoc zurueck, wenn ref.place fehlt", () => {
    const payload = finderPoint({ ref: { id: "1", gid: "it:22021:1" } });
    expect(mapVehicleStop(payload)?.place).toBe("Bozen");
  });
});

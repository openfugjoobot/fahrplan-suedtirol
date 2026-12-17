import { describe, expect, it } from "vitest";
import { countInterchanges, isRideLeg, type Leg } from "../connection";

/** Nur die Felder, um die es hier geht — `countInterchanges` liest `modeType`. */
const etappe = (modeType?: string): Pick<Leg, "modeType"> => ({ modeType });

const bus = etappe("3");
const zug = etappe("6");
/** EFA mode.type 99 = Fussweg, 100 = Weg zur Haltestelle. */
const fussweg = etappe("99");
const wegZurHaltestelle = etappe("100");

describe("isRideLeg", () => {
  it("erkennt Fusswege an mode.type 99 und 100", () => {
    expect(isRideLeg(fussweg)).toBe(false);
    expect(isRideLeg(wegZurHaltestelle)).toBe(false);
  });

  it("zaehlt Bus, Bahn und Seilbahn als Fahrt", () => {
    expect(isRideLeg(bus)).toBe(true);
    expect(isRideLeg(zug)).toBe(true);
    expect(isRideLeg(etappe("7"))).toBe(true);
  });

  it("ohne modeType gilt die Etappe als Fahrt", () => {
    // EFA laesst das Feld gelegentlich weg; ein Fussweg ist es dann nicht.
    expect(isRideLeg(etappe())).toBe(true);
  });
});

describe("countInterchanges", () => {
  it("zaehlt die Wechsel zwischen Fahrten", () => {
    expect(countInterchanges([bus])).toBe(0);
    expect(countInterchanges([bus, zug])).toBe(1);
    expect(countInterchanges([bus, zug, zug])).toBe(2);
  });

  it("Fusswege sind kein Umstieg", () => {
    // Fussweg zur Haltestelle: Einstieg, kein Umstieg.
    expect(countInterchanges([wegZurHaltestelle, bus])).toBe(0);
    // Fussweg am Ziel: Ausstieg, kein Umstieg.
    expect(countInterchanges([bus, fussweg])).toBe(0);
    // Fussweg zwischen zwei Fahrten: der Wechsel selbst zaehlt — einmal.
    expect(countInterchanges([bus, wegZurHaltestelle, zug])).toBe(1);
    expect(countInterchanges([fussweg, bus, fussweg, zug, fussweg])).toBe(1);
  });

  it("nur Fusswege: keine Umstiege", () => {
    expect(countInterchanges([fussweg, wegZurHaltestelle])).toBe(0);
    expect(countInterchanges([])).toBe(0);
  });
});

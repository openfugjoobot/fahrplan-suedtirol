import { describe, expect, it } from "vitest";

/**
 * Liefert die Karte den Datensatz, den sie zuletzt bekommen hat?
 *
 * Der Fehler vom 12.11.: Beim Start waren die Fahrzeuge eingeschaltet, die
 * Positionen kamen aber an, bevor Quelle und Layer standen. Ein Setzen auf
 * eine fehlende Quelle ist wirkungslos, und ohne neuen Datenstand blieb die
 * Karte leer — erst Aus- und Einschalten zeichnete (weil dann ein Abruf mit
 * vorhandener Quelle kam). `latestData` hält den letzten Satz, damit der
 * Aufbau ihn nachziehen kann.
 */
import { createLatestData } from "../latestData";

const latestData = createLatestData<unknown>;

describe("latestData", () => {
  it("merkt sich Daten, die vor der Quelle kamen", () => {
    const store = latestData();
    store.push(undefined, { type: "FeatureCollection", features: [{ id: "a" }] });
    const calls: unknown[] = [];
    const source = { setData: (data: unknown) => calls.push(data) };
    store.repeat(source);
    expect(calls).toHaveLength(1);
    expect((calls[0] as { features: unknown[] }).features).toHaveLength(1);
  });

  it("setzt live auf eine vorhandene Quelle", () => {
    const store = latestData();
    const calls: unknown[] = [];
    const source = { setData: (data: unknown) => calls.push(data) };
    store.push(source, { type: "FeatureCollection", features: [] });
    expect(calls).toHaveLength(1);
  });

  it("wiederholt beim Aufbau den letzten Stand, nicht den ersten", () => {
    const store = latestData();
    store.push(undefined, { n: 1 });
    store.push(undefined, { n: 2 });
    const calls: Array<{ n: number }> = [];
    store.repeat({ setData: (data) => calls.push(data as { n: number }) });
    expect(calls.map((c) => c.n)).toEqual([2]);
  });
});

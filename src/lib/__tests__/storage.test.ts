import { describe, expect, test, beforeEach } from "vitest";
import type { Stop } from "@/domain/stop";
import { storage } from "../storage";

const stop = (id: string, name = `Halt ${id}`): Stop => ({ id, name, place: "Bozen" });

describe("storage favorites", () => {
  beforeEach(() => window.localStorage.clear());

  test("uebernimmt alte sta-mbk-Favoriten und migriert sie", () => {
    window.localStorage.setItem("sta-mbk:favorites", JSON.stringify([stop("alt")]));
    expect(storage.favorites().map((s) => s.id)).toEqual(["alt"]);
    expect(window.localStorage.getItem("fahrplan:favorites")).not.toBeNull();
    expect(window.localStorage.getItem("sta-mbk:favorites")).toBeNull();
  });

  test("legt Favoriten an und entfernt sie wieder", () => {
    expect(storage.favorites()).toEqual([]);
    storage.toggleFavorite(stop("1"));
    storage.toggleFavorite(stop("2"));
    expect(storage.favorites().map((s) => s.id)).toEqual(["2", "1"]);

    storage.toggleFavorite(stop("1"));
    expect(storage.favorites().map((s) => s.id)).toEqual(["2"]);
  });

  test("behält höchstens zwölf Favoriten, der neueste steht vorn", () => {
    for (let i = 0; i < 15; i += 1) storage.toggleFavorite(stop(String(i)));
    const list = storage.favorites();
    expect(list).toHaveLength(12);
    expect(list[0].id).toBe("14");
  });

  test("doppeltes Hinzufügen erzeugt keinen zweiten Eintrag", () => {
    storage.toggleFavorite(stop("1"));
    storage.favorites();
    // toggle entfernt bei zweitem Aufruf — das ist gewollt
    expect(storage.favorites()).toHaveLength(1);
  });
});

/**
 * Filter und Verkehrsmittel liegen unter derselben Benennung wie Favoriten und
 * Verlauf (`fahrplan:*`), damit bestehende Daten weiterlaufen.
 */
describe("storage Filter und Verkehrsmittel", () => {
  beforeEach(() => window.localStorage.clear());

  test("Filter: nichts gespeichert heißt null (Standardwerte gelten)", () => {
    expect(storage.filters()).toBeNull();
    expect(window.localStorage.getItem("fahrplan:filters")).toBeNull();
  });

  test("Filter werden geschrieben und gelesen", () => {
    storage.setFilters({ routeType: "leastwalking", maxChanges: 1 });
    expect(storage.filters()).toMatchObject({ routeType: "leastwalking", maxChanges: 1 });
    expect(window.localStorage.getItem("fahrplan:filters")).toContain("leastwalking");
  });

  test("entfernte Barrierefreiheit-Haekchen werden beim Lesen verworfen", () => {
    /*
      Sie standen in alten Speicherstaenden weiter auf „an" (17.12. entfernt) —
      eine Suche mit Filter, den es in der Maske nicht mehr gibt.
    */
    window.localStorage.setItem(
      "fahrplan:filters",
      JSON.stringify({ routeType: "leasttime", noStairs: true, longDistance: true }),
    );
    expect(storage.filters()).toEqual({ routeType: "leasttime" });
  });

  test("Verkehrsmittel werden geschrieben und gelesen", () => {
    expect(storage.modes()).toBeNull();
    storage.setModes(["bus"]);
    expect(storage.modes()).toEqual(["bus"]);
  });

  test("kaputte Daten fallen auf den Standard zurück", () => {
    window.localStorage.setItem("fahrplan:filters", "{kein json");
    expect(storage.filters()).toBeNull();
  });
});

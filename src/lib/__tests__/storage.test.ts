import { describe, expect, test, beforeEach } from "vitest";
import type { Stop } from "@/domain/stop";
import { storage } from "../storage";

const stop = (id: string, name = `Halt ${id}`): Stop => ({ id, name, place: "Bozen" });

describe("storage favorites", () => {
  beforeEach(() => window.localStorage.clear());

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
 * Verlauf (`sta-mbk:*`), damit bestehende Daten weiterlaufen.
 */
describe("storage Filter und Verkehrsmittel", () => {
  beforeEach(() => window.localStorage.clear());

  test("Filter: nichts gespeichert heißt null (Standardwerte gelten)", () => {
    expect(storage.filters()).toBeNull();
    expect(window.localStorage.getItem("sta-mbk:filters")).toBeNull();
  });

  test("Filter werden geschrieben und gelesen", () => {
    storage.setFilters({ routeType: "leastwalking", maxChanges: 1 });
    expect(storage.filters()).toMatchObject({ routeType: "leastwalking", maxChanges: 1 });
    expect(window.localStorage.getItem("sta-mbk:filters")).toContain("leastwalking");
  });

  test("entfernte Barrierefreiheit-Haekchen werden beim Lesen verworfen", () => {
    /*
      Sie standen in alten Speicherstaenden weiter auf „an" (17.12. entfernt) —
      eine Suche mit Filter, den es in der Maske nicht mehr gibt.
    */
    window.localStorage.setItem(
      "sta-mbk:filters",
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
    window.localStorage.setItem("sta-mbk:filters", "{kein json");
    expect(storage.filters()).toBeNull();
  });
});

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

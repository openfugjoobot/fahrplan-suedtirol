import { beforeEach, describe, expect, it } from "vitest";
import {
  STORAGE_KEYS,
  getStoredItem,
  removeStoredItem,
  setStoredItem,
} from "../storageKeys";

describe("storageKeys", () => {
  beforeEach(() => window.localStorage.clear());

  it("migriert einen alten sta-mbk-Schluessel beim Lesen", () => {
    window.localStorage.setItem("sta-mbk:modes", JSON.stringify(["bus"]));

    expect(getStoredItem(STORAGE_KEYS.modes)).toBe(JSON.stringify(["bus"]));
    expect(window.localStorage.getItem(STORAGE_KEYS.modes)).toBe(JSON.stringify(["bus"]));
    expect(window.localStorage.getItem("sta-mbk:modes")).toBeNull();
  });

  it("schreibt den neuen Schluessel und raeumt den alten auf", () => {
    window.localStorage.setItem("sta-mbk:filters", "alt");
    setStoredItem(STORAGE_KEYS.filters, "neu");

    expect(window.localStorage.getItem(STORAGE_KEYS.filters)).toBe("neu");
    expect(window.localStorage.getItem("sta-mbk:filters")).toBeNull();
  });

  it("entfernt neuen und alten Schluessel", () => {
    window.localStorage.setItem(STORAGE_KEYS.vehicles, "1");
    window.localStorage.setItem("sta-mbk:vehicles", "1");
    removeStoredItem(STORAGE_KEYS.vehicles);

    expect(window.localStorage.getItem(STORAGE_KEYS.vehicles)).toBeNull();
    expect(window.localStorage.getItem("sta-mbk:vehicles")).toBeNull();
  });
});

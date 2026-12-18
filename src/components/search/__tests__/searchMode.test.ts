import { beforeEach, describe, expect, it } from "vitest";
import {
  SEARCH_MODE_KEY,
  SEARCH_MODE_BOOT_SCRIPT,
  readSearchMode,
  writeSearchMode,
} from "../searchMode";

describe("searchMode", () => {
  beforeEach(() => window.localStorage.clear());

  it("migriert den alten sta-mbk-Schluessel beim Lesen", () => {
    window.localStorage.setItem("sta-mbk:search-mode", "ring");
    expect(readSearchMode()).toBe("ring");
    expect(window.localStorage.getItem(SEARCH_MODE_KEY)).toBe("ring");
    expect(window.localStorage.getItem("sta-mbk:search-mode")).toBeNull();
  });

  it("schreibt den neuen Schluessel", () => {
    writeSearchMode("ring");
    expect(window.localStorage.getItem(SEARCH_MODE_KEY)).toBe("ring");
  });

  it("Boot-Skript uebernimmt den alten Schluessel", () => {
    window.localStorage.setItem("sta-mbk:search-mode", "ring");
    new Function(SEARCH_MODE_BOOT_SCRIPT)();
    expect(document.documentElement.dataset.searchMode).toBe("ring");
    expect(window.localStorage.getItem(SEARCH_MODE_KEY)).toBe("ring");
    expect(window.localStorage.getItem("sta-mbk:search-mode")).toBeNull();
  });
});

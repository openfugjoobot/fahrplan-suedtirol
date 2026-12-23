import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { VEHICLES_CHANGE_EVENT, VEHICLES_KEY } from "@/components/shell/AppShell";

import { useMapBearing, useMapLayer, useVehiclesLayer } from "../useMapChrome";

beforeEach(() => {
  delete document.documentElement.dataset.theme;
  window.localStorage.clear();
});

afterEach(() => {
  delete document.documentElement.dataset.theme;
  window.localStorage.clear();
});

/** MutationObserver laeuft asynchron — den Mikrotask abwarten. */
async function naechsterTick() {
  await act(async () => {
    await Promise.resolve();
  });
}

describe("useMapLayer", () => {
  it("startet im Dunkelmodus mit dem Kontrast-Satz", () => {
    // Der Boot-Effekt setzt `data-theme` vor dem ersten Render; sonst blitzte
    // beim Neuladen im Dunkeln die helle Karte auf (gemeldet 29.10.).
    document.documentElement.dataset.theme = "dark";
    const { result } = renderHook(() => useMapLayer());
    expect(result.current[0]).toBe("contrast");
  });

  it("folgt dem Umschalten am <html>", async () => {
    const { result } = renderHook(() => useMapLayer());
    expect(result.current[0]).toBe("standard");

    document.documentElement.dataset.theme = "dark";
    await naechsterTick();
    expect(result.current[0]).toBe("contrast");

    document.documentElement.dataset.theme = "light";
    await naechsterTick();
    expect(result.current[0]).toBe("standard");
  });

  it("laesst Satellit in Ruhe", async () => {
    const { result } = renderHook(() => useMapLayer());
    act(() => result.current[1]("satellite"));

    document.documentElement.dataset.theme = "dark";
    await naechsterTick();
    // Eine bewusste Satellit-Wahl darf der Themenwechsel nicht ueberschreiben
    // (gemeldet 29.10.).
    expect(result.current[0]).toBe("satellite");
  });
});

describe("useVehiclesLayer", () => {
  it("liest den gespeicherten Schalter", () => {
    window.localStorage.setItem(VEHICLES_KEY, "1");
    const { result } = renderHook(() => useVehiclesLayer());
    expect(result.current).toBe(true);
  });

  it("folgt dem Ereignis aus dem eigenen Tab", () => {
    const { result } = renderHook(() => useVehiclesLayer());
    expect(result.current).toBe(false);

    // `storage` feuert nur in anderen Tabs; im eigenen meldet AppShell das hier.
    act(() => {
      window.localStorage.setItem(VEHICLES_KEY, "1");
      window.dispatchEvent(new Event(VEHICLES_CHANGE_EVENT));
    });
    expect(result.current).toBe(true);
  });

  it("ignoriert fremde Schluessel im storage-Ereignis", () => {
    const { result } = renderHook(() => useVehiclesLayer());
    act(() => {
      window.localStorage.setItem(VEHICLES_KEY, "1");
      window.dispatchEvent(new StorageEvent("storage", { key: "fahrplan:favorites" }));
    });
    expect(result.current).toBe(false);
  });
});

describe("useMapBearing", () => {
  /** Minimale Karte: nur die Ereignisse, die der Hook abonniert. */
  function fakeMap() {
    const handler = new Set<() => void>();
    return {
      map: {
        getBearing: () => -37,
        on: (_: string, fn: () => void) => handler.add(fn),
        off: (_: string, fn: () => void) => handler.delete(fn),
      } as unknown as Parameters<typeof useMapBearing>[0],
      /** Wie MapLibre am Ende einer Drehung. */
      drehen: () => {
        for (const fn of handler) fn();
      },
    };
  }

  it("startet nach Norden, solange niemand dreht", () => {
    const { result } = renderHook(() => useMapBearing(null));
    expect(result.current).toBe(0);
  });

  it("meldet die gedrehte Karte am Ende der Drehung", () => {
    const { map, drehen } = fakeMap();
    const { result } = renderHook(() => useMapBearing(map));

    expect(result.current).toBe(-37);
    act(() => drehen());
    expect(result.current).toBe(-37);
  });
});

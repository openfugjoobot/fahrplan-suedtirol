import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VEHICLES_CHANGE_EVENT, VEHICLES_KEY } from "@/components/shell/AppShell";

/** Der Sensor wird ersetzt: im Test gibt es keine Geraetebewegung. */
const enable = vi.fn();
let headingWert: number | null = null;

vi.mock("../useDeviceHeading", () => ({
  useDeviceHeading: () => ({ heading: headingWert, denied: false, enable }),
}));

import { useMapLayer, useMapOrientation, useVehiclesLayer } from "../useMapChrome";

beforeEach(() => {
  enable.mockClear();
  headingWert = null;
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

describe("useMapOrientation", () => {
  it("startet nach Norden", () => {
    const { result } = renderHook(() => useMapOrientation());
    expect(result.current.mode).toBe("north");
    expect(result.current.bearing).toBe(0);
    expect(result.current.spec.rotationLocked).toBe(true);
  });

  it("schaltet auf Kurs folgen und fragt dabei den Sensor an", () => {
    const { result } = renderHook(() => useMapOrientation());

    act(() => result.current.toggle());

    expect(result.current.mode).toBe("heading");
    // Die Erlaubnis-Anfrage muss aus der Geste kommen (iOS).
    expect(enable).toHaveBeenCalledTimes(1);
  });

  it("gibt im Modus „frei drehen“ keine Ausrichtung vor", () => {
    // Sonst zoege jeder Render die Karte zurueck und das Drehen per Geste
    // waere wirkungslos.
    const { result } = renderHook(() => useMapOrientation());
    act(() => result.current.toggle()); // north -> heading
    act(() => result.current.toggle()); // heading -> free

    expect(result.current.mode).toBe("free");
    expect(result.current.bearing).toBeNull();
    expect(result.current.spec.rotationLocked).toBe(false);
  });

  it("zeigt in „frei drehen“ die gedrehte Karte auf der Nadel", () => {
    const { result } = renderHook(() => useMapOrientation());
    act(() => result.current.toggle());
    act(() => result.current.toggle());

    act(() => result.current.onBearingChange(-37));

    // Die Karte bleibt, wie der Finger sie gelassen hat — die Nadel folgt.
    expect(result.current.bearing).toBeNull();
    expect(result.current.displayBearing).toBe(-37);
  });

  it("nimmt den Geraetekurs als Ausrichtung, sobald er da ist", () => {
    headingWert = 137;
    const { result } = renderHook(() => useMapOrientation());
    act(() => result.current.toggle());
    expect(result.current.bearing).toBe(137);
  });

  it("bleibt nach Norden, solange der Sensor nichts liefert", () => {
    headingWert = null;
    const { result } = renderHook(() => useMapOrientation());
    act(() => result.current.toggle());
    // Im Modus „Kurs folgen" ohne Sensorwert: Norden, nicht irgendein Kurs.
    expect(result.current.mode).toBe("heading");
    expect(result.current.bearing).toBe(0);
  });
});

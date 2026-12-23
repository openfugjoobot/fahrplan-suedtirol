import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOCATION_FRESH_MS, useGeolocation } from "../useGeolocation";

/**
 * Der eigene Standort mit seinen Regeln aus den Fehlermeldungen:
 * `maximumAge: 0` (kein Standort vom Seitenaufruf), geteilte Abfrage (kein
 * Timeout durch zwei parallele Aufrufe), frischer Fix wird wiederverwendet,
 * alter Standort bleibt Rueckfall — aber sichtbar als Fehler.
 */

const getCurrentPosition = vi.fn();

const fix = (lon: number, lat: number) => ({ coords: { longitude: lon, latitude: lat } }) as GeolocationPosition;
const answer = (lon: number, lat: number) =>
  getCurrentPosition.mockImplementationOnce((ok: PositionCallback) => ok(fix(lon, lat)));
const fail = () =>
  getCurrentPosition.mockImplementationOnce((_ok: PositionCallback, err?: PositionErrorCallback | null) =>
    err?.({} as GeolocationPositionError),
  );

beforeEach(() => {
  getCurrentPosition.mockReset();
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "geolocation");
});

describe("locate", () => {
  it("meldet den Standort mit sechs Nachkommastellen weiter", async () => {
    const onPick = vi.fn();
    const { result } = renderHook(() => useGeolocation({ onPick }));
    answer(11.3548123, 46.4983123);

    await act(() => result.current.locate("start"));

    expect(onPick).toHaveBeenCalledWith("start", "11.354812,46.498312");
    expect(result.current.myLocation).toBe("11.354812,46.498312");
    // Erster Fix: die Karte zieht einmal dorthin.
    expect(result.current.focusMyLocation).toBe("11.354812,46.498312");
    expect(result.current.locationError).toBe(false);
  });

  it("schliesst den Standort des Browsers aus", async () => {
    // Sonst lieferte der Knopf dauerhaft die Position vom Seitenaufruf
    // (gemeldet 02.12.).
    const { result } = renderHook(() => useGeolocation({ onPick: vi.fn() }));
    answer(11.3, 46.4);
    await act(() => result.current.locate("start"));

    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({
      enableHighAccuracy: true,
      maximumAge: 0,
    });
  });

  it("verwendet einen frischen Fix wieder, statt neu zu orten", async () => {
    const { result } = renderHook(() => useGeolocation({ onPick: vi.fn() }));
    answer(11.3, 46.4);
    await act(() => result.current.locate("start"));
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);

    await act(() => result.current.locate("start"));
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it("ortet wieder, wenn der letzte Fix zu alt ist", async () => {
    const { result } = renderHook(() => useGeolocation({ onPick: vi.fn() }));
    answer(11.3, 46.4);
    await act(() => result.current.locate("start"));

    vi.advanceTimersByTime(LOCATION_FRESH_MS + 1);
    answer(11.31, 46.41);
    await act(() => result.current.locate("start"));

    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(result.current.myLocation).toBe("11.310000,46.410000");
  });

  it("teilt eine laufende Abfrage, statt sie zu verdoppeln", async () => {
    // Zwei parallele getCurrentPosition laufen auf manchen Geraeten in einen
    // Timeout (Code 3) — etwa solange der Berechtigungsdialog offen ist.
    const { result } = renderHook(() => useGeolocation({ onPick: vi.fn() }));
    answer(11.3, 46.4);

    await act(async () => {
      await Promise.all([result.current.locate("start"), result.current.locate("target")]);
    });

    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it("nimmt den letzten bekannten Standort als Rueckfall und sagt es", async () => {
    const onPick = vi.fn();
    const { result } = renderHook(() => useGeolocation({ onPick }));
    answer(11.3, 46.4);
    await act(() => result.current.locate("start"));

    // Zeitlimit oder entzogene Berechtigung beim naechsten Tipp.
    vi.advanceTimersByTime(LOCATION_FRESH_MS + 1);
    fail();
    onPick.mockClear();
    await act(() => result.current.locate("target"));

    expect(onPick).toHaveBeenCalledWith("target", "11.300000,46.400000");
    expect(result.current.locationError).toBe(true);
  });

  it("meldet den Fehler, wenn es auch keinen alten Standort gibt", async () => {
    const onPick = vi.fn();
    const { result } = renderHook(() => useGeolocation({ onPick }));
    fail();

    await act(() => result.current.locate("start"));

    expect(onPick).not.toHaveBeenCalled();
    expect(result.current.locationError).toBe(true);
    expect(result.current.locating).toBeNull();
  });

  it("tut nichts ohne Geolocation im Browser", async () => {
    Reflect.deleteProperty(navigator, "geolocation");
    const onPick = vi.fn();
    const { result } = renderHook(() => useGeolocation({ onPick }));

    await act(() => result.current.locate("start"));

    expect(onPick).not.toHaveBeenCalled();
  });
});

describe("refreshLocation", () => {
  it("liefert die Position in Zahlen und merkt sie sich", async () => {
    const { result } = renderHook(() => useGeolocation({ onPick: vi.fn() }));
    answer(11.5, 46.5);

    let ergebnis: { lat: number; lon: number } | null = null;
    await act(async () => {
      ergebnis = await result.current.refreshLocation();
    });

    expect(ergebnis).toEqual({ lat: 46.5, lon: 11.5 });
    expect(result.current.myLocation).toBe("11.500000,46.500000");
  });

  it("meldet den Fehler, wenn keine Position kommt", async () => {
    const { result } = renderHook(() => useGeolocation({ onPick: vi.fn() }));
    fail();

    let ergebnis: { lat: number; lon: number } | null = { lat: 1, lon: 1 };
    await act(async () => {
      ergebnis = await result.current.refreshLocation();
    });

    expect(ergebnis).toBeNull();
    expect(result.current.locationError).toBe(true);
  });
});

describe("Fix und Fehler von aussen (nativer Standort-Knopf)", () => {
  it("merkt einen gemeldeten Fix in derselben Koordinatenform", () => {
    /*
      Die Karte meldet `{lat, lon}` aus `GeolocateControl`; die Form `"lon,lat"`
      mit sechs Nachkommastellen bleibt in diesem Hook, damit sie nicht in
      `TimetableApp` nachgebaut wird.
    */
    const { result } = renderHook(() => useGeolocation({ onPick: vi.fn() }));

    act(() => result.current.rememberFixAt(46.4972123, 11.3506123));

    expect(result.current.myLocation).toBe("11.350612,46.497212");
    // Kein Fokus: die Kamera hat das Control schon gefahren.
    expect(result.current.focusMyLocation).toBeNull();
  });

  it("setzt den Fehlerzustand der Maske, ohne selbst zu orten", () => {
    const { result } = renderHook(() => useGeolocation({ onPick: vi.fn() }));

    act(() => result.current.noteLocationError());

    expect(result.current.locationError).toBe(true);
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });
});

describe("consumeFocusMyLocation", () => {
  it("loescht den Fokuspunkt, damit die Karte nicht erneut dorthin zieht", async () => {
    const { result } = renderHook(() => useGeolocation({ onPick: vi.fn() }));
    answer(11.3, 46.4);
    await act(() => result.current.locate("start"));
    expect(result.current.focusMyLocation).not.toBeNull();

    act(() => result.current.clearFocus());
    expect(result.current.focusMyLocation).toBeNull();
  });
});

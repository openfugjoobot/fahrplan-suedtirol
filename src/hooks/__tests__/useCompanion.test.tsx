import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialCompanionState, type CompanionPlan } from "@/domain/companion";
import { writeCompanion } from "@/lib/companionStorage";
import { withI18n } from "@/i18n/testing";
import { useCompanion } from "../useCompanion";

const NOW = 1_700_000_000_000;
const POSITION_REFRESH_MS = 5_000;

const plan: CompanionPlan = {
  id: "plan-position",
  createdAt: NOW,
  origin: { id: "a", name: "Start" },
  destination: { id: "b", name: "Ziel" },
  legs: [
    {
      index: 0,
      line: "",
      direction: "Ziel",
      product: "Foot",
      walk: true,
      from: { id: "a", name: "Start", planned: "23:59" },
      to: { id: "b", name: "Ziel", planned: "23:59" },
    },
  ],
  leadMinutes: 5,
  alightStopsBefore: 2,
  noticeKeys: [],
};

const wrapper = ({ children }: { children: React.ReactNode }) =>
  withI18n(children);

const fix = (longitude: number, latitude: number) =>
  ({
    coords: {
      longitude,
      latitude,
      accuracy: 8,
    },
  }) as GeolocationPosition;

describe("useCompanion Ortung", () => {
  const watchPosition = vi.fn();
  const clearWatch = vi.fn();
  const getCurrentPosition = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    // Planzeit und Systemuhr müssen zusammenpassen: sonst hängt das Ergebnis
    // davon ab, zu welcher Tageszeit der Test läuft (12-h-Wrap in clockDelta).
    vi.setSystemTime(NOW);
    window.localStorage.clear();
    watchPosition.mockReset();
    clearWatch.mockReset();
    getCurrentPosition.mockReset();
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: { watchPosition, clearWatch, getCurrentPosition },
    });
    writeCompanion({
      plan,
      state: { ...initialCompanionState(plan, NOW), phase: "riding" },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 200 })),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "geolocation");
    window.localStorage.clear();
  });

  it("holt die GPS-Position regelmaessig frisch nach", async () => {
    let watchCallback: PositionCallback | null = null;
    watchPosition.mockImplementation((ok: PositionCallback) => {
      watchCallback = ok;
      return 1;
    });
    getCurrentPosition.mockImplementation((ok: PositionCallback) => {
      ok(fix(11.2, 46.2));
    });

    const { result, unmount } = renderHook(() => useCompanion(), {
      wrapper,
    });
    await act(async () => {});

    expect(watchPosition).toHaveBeenCalledTimes(1);
    expect(watchPosition.mock.calls[0][2]).toMatchObject({
      enableHighAccuracy: true,
      maximumAge: 0,
    });
    // Sofort ein frischer Fix, danach im 5-s-Takt.
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);

    act(() => {
      watchCallback?.(fix(11.1, 46.1));
    });
    expect(result.current.position).toMatchObject({ lon: 11.1, lat: 46.1 });

    act(() => {
      vi.advanceTimersByTime(POSITION_REFRESH_MS);
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({
      enableHighAccuracy: true,
      maximumAge: 0,
    });
    expect(result.current.position).toMatchObject({ lon: 11.2, lat: 46.2 });

    unmount();
    expect(clearWatch).toHaveBeenCalledWith(1);
  });

  it("ortet nur bei eingeschaltetem trackPosition und stoppt sofort beim Ausschalten", async () => {
    watchPosition.mockReturnValue(7);
    getCurrentPosition.mockImplementation((ok: PositionCallback) => {
      ok(fix(11.2, 46.2));
    });

    const { result, rerender, unmount } = renderHook(
      ({ track }) => useCompanion({ trackPosition: track }),
      { wrapper, initialProps: { track: false } },
    );
    await act(async () => {});

    expect(watchPosition).not.toHaveBeenCalled();
    expect(getCurrentPosition).not.toHaveBeenCalled();

    rerender({ track: true });
    await act(async () => {});
    expect(watchPosition).toHaveBeenCalledTimes(1);
    // Der Start-Takt holt sofort einen Fix; danach alle 5 s.
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(POSITION_REFRESH_MS);
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(result.current.position).toMatchObject({ lon: 11.2, lat: 46.2 });

    rerender({ track: false });
    expect(clearWatch).toHaveBeenCalledWith(7);
    expect(result.current.position).toBeNull();

    act(() => {
      vi.advanceTimersByTime(POSITION_REFRESH_MS * 3);
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(watchPosition).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("ortet vor und nach dem Fahrtbeginn im genauen Takt", async () => {
    writeCompanion({
      plan,
      state: initialCompanionState(plan, NOW),
    });
    watchPosition.mockReturnValue(9);
    getCurrentPosition.mockImplementation((ok: PositionCallback) => {
      ok(fix(11.3, 46.3));
    });

    const { result, unmount } = renderHook(() => useCompanion(), { wrapper });
    await act(async () => {});
    // Schon vor dem Einstieg: Watch plus 5-s-Nachfassen.
    expect(watchPosition).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({
      enableHighAccuracy: true,
      maximumAge: 0,
    });
    expect(result.current.position).toMatchObject({ lon: 11.3, lat: 46.3 });

    act(() => {
      vi.advanceTimersByTime(POSITION_REFRESH_MS);
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);

    act(() => {
      result.current.correct("boarded");
    });
    await act(async () => {});
    expect(watchPosition).toHaveBeenCalledTimes(1);
    act(() => {
      vi.advanceTimersByTime(POSITION_REFRESH_MS);
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(3);
    expect(result.current.position).toMatchObject({ lon: 11.3, lat: 46.3 });
    unmount();
  });

  it("schaltet den Fussweg beim Verlassen des Fangradius weiter", async () => {
    const walkPlan: CompanionPlan = {
      ...plan,
      legs: [
        {
          ...plan.legs[0],
          from: { id: "a", name: "Start", planned: "23:59", coords: "11.3,46.3" },
          to: { id: "b", name: "Ziel", planned: "23:59", coords: "11.4,46.4" },
        },
      ],
    };
    writeCompanion({ plan: walkPlan, state: initialCompanionState(walkPlan, NOW) });

    let watchCallback: PositionCallback | null = null;
    watchPosition.mockImplementation((ok: PositionCallback) => {
      watchCallback = ok;
      return 4;
    });
    // Der erste Fix kommt bewusst aus dem Watch, nicht aus dem Sofort-Abruf.
    getCurrentPosition.mockImplementation(() => {});

    const { result } = renderHook(() => useCompanion(), { wrapper });
    await act(async () => {});

    // Im Fangradius: der Reducer merkt sich den Startpunkt, startet aber nicht.
    act(() => {
      watchCallback?.(fix(11.3, 46.3));
    });
    await act(async () => {});
    expect(result.current.state?.phase).toBe("before-boarding");

    // Verlassen des Fangradius: der Fussweg gilt als losgegangen.
    act(() => {
      watchCallback?.(fix(11.31, 46.3));
    });
    await act(async () => {});
    expect(result.current.state?.phase).toBe("riding");
    expect(result.current.state?.legIndex).toBe(0);
  });

  it("loescht einen EFA-Fehler nicht durch einen reinen GPS-Fix", async () => {
    const ridePlan: CompanionPlan = {
      ...plan,
      legs: [
        {
          ...plan.legs[0],
          walk: false,
          line: "201",
          tripKey: "1",
          lineStateless: "apb:01201: :R:26a",
          date: "2026-12-18",
          from: { id: "a", name: "Start", planned: "23:59", coords: "11.3,46.3" },
          to: { id: "b", name: "Ziel", planned: "23:59", coords: "11.4,46.4" },
        },
      ],
    };
    writeCompanion({ plan: ridePlan, state: initialCompanionState(ridePlan, NOW) });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 500 })),
    );

    let watchCallback: PositionCallback | null = null;
    watchPosition.mockImplementation((ok: PositionCallback) => {
      watchCallback = ok;
      return 5;
    });
    getCurrentPosition.mockImplementation(() => {});

    const { result } = renderHook(() => useCompanion(), { wrapper });
    await act(async () => {});
    expect(result.current.error).toBe(true);

    act(() => {
      watchCallback?.(fix(11.3, 46.3));
    });
    await act(async () => {});
    expect(result.current.position).toMatchObject({ lon: 11.3, lat: 46.3 });
    expect(result.current.error).toBe(true);
  });

  it("laesst ein per GPS erkanntes Losfahren nicht von einer spaeten EFA-Antwort zuruecksetzen", async () => {
    const ridePlan: CompanionPlan = {
      ...plan,
      legs: [
        {
          ...plan.legs[0],
          walk: false,
          line: "201",
          tripKey: "1",
          lineStateless: "apb:01201: :R:26a",
          date: "2026-12-18",
          from: { id: "a", name: "Start", planned: "23:59", coords: "11.3,46.3" },
          to: { id: "b", name: "Ziel", planned: "23:59", coords: "11.4,46.4" },
        },
      ],
    };
    writeCompanion({ plan: ridePlan, state: initialCompanionState(ridePlan, NOW) });

    let resolveTrip!: (response: Response) => void;
    const tripResponse = new Promise<Response>((resolve) => {
      resolveTrip = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        if (String(input).includes("/api/trip-run")) return tripResponse;
        return Promise.resolve(
          new Response(JSON.stringify({ departures: [] }), { status: 200 }),
        );
      }),
    );

    let watchCallback: PositionCallback | null = null;
    watchPosition.mockImplementation((ok: PositionCallback) => {
      watchCallback = ok;
      return 6;
    });
    getCurrentPosition.mockImplementation(() => {});

    const { result } = renderHook(() => useCompanion(), { wrapper });
    await act(async () => {});

    // Im Fangradius, dann verlassen: der GPS-Fix schaltet auf „riding".
    act(() => {
      watchCallback?.(fix(11.3, 46.3));
    });
    await act(async () => {});
    act(() => {
      watchCallback?.(fix(11.31, 46.3));
    });
    await act(async () => {});
    expect(result.current.state?.phase).toBe("riding");

    // Die erst jetzt eintreffende EFA-Antwort darf den Zustand nicht zurueckdrehen.
    await act(async () => {
      resolveTrip(
        new Response(
          JSON.stringify({ destination: "Ziel", lineName: "201", stops: [], path: null }),
          { status: 200 },
        ),
      );
    });
    expect(result.current.state?.phase).toBe("riding");
  });

  it("behaelt das Fangradius-Wissen, wenn der Watch ausfaellt und die EFA-Auswertung weiterlaeuft", async () => {
    const ridePlan: CompanionPlan = {
      ...plan,
      legs: [
        {
          ...plan.legs[0],
          walk: false,
          line: "201",
          tripKey: "1",
          lineStateless: "apb:01201: :R:26a",
          date: "2026-12-18",
          from: { id: "a", name: "Start", planned: "23:59", coords: "11.3,46.3" },
          to: { id: "b", name: "Ziel", planned: "23:59", coords: "11.4,46.4" },
        },
      ],
    };
    writeCompanion({
      plan: ridePlan,
      state: { ...initialCompanionState(ridePlan, NOW), phase: "riding" },
    });

    let watchCallback: PositionCallback | null = null;
    let watchError: PositionErrorCallback | null = null;
    watchPosition.mockImplementation((ok: PositionCallback, err: PositionErrorCallback) => {
      watchCallback = ok;
      watchError = err;
      return 9;
    });
    // Nachfassen liefert nichts: nur der Watch hat bisher Fixes geliefert.
    getCurrentPosition.mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes("/api/trip-run")
          ? new Response(
              JSON.stringify({ destination: "Ziel", lineName: "201", stops: [], path: null }),
              { status: 200 },
            )
          : new Response("{}", { status: 200 }),
      ),
    );

    const { result } = renderHook(() => useCompanion(), { wrapper });
    await act(async () => {});

    act(() => {
      watchCallback?.(fix(11.3, 46.3));
    });
    await act(async () => {});
    expect(result.current.state?.lastFromDistanceM).toBeLessThanOrEqual(60);

    // Watch faellt aus: die Ortung im Ref ist weg, der Zustand muss bleiben.
    act(() => {
      watchError?.({ code: 3, message: "timeout" } as GeolocationPositionError);
    });
    await act(async () => {
      result.current.refresh();
    });
    expect(result.current.position).toBeNull();
    expect(result.current.state?.lastFromDistanceM).toBeLessThanOrEqual(60);
  });

  it("ortet nicht, wenn der Standort-Schalter aus ist", async () => {
    writeCompanion({
      plan,
      state: initialCompanionState(plan, NOW),
    });
    getCurrentPosition.mockImplementation((ok: PositionCallback) => {
      ok(fix(11.3, 46.3));
    });

    const { unmount } = renderHook(
      () => useCompanion({ trackPosition: false }),
      { wrapper },
    );
    await act(async () => {});
    act(() => {
      vi.advanceTimersByTime(120_000);
    });
    expect(watchPosition).not.toHaveBeenCalled();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    unmount();
  });
});

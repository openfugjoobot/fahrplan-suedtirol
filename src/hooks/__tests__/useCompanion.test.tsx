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

    act(() => {
      watchCallback?.(fix(11.1, 46.1));
    });
    expect(result.current.position).toMatchObject({ lon: 11.1, lat: 46.1 });

    act(() => {
      vi.advanceTimersByTime(POSITION_REFRESH_MS);
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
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

    act(() => {
      vi.advanceTimersByTime(POSITION_REFRESH_MS);
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(result.current.position).toMatchObject({ lon: 11.2, lat: 46.2 });

    rerender({ track: false });
    expect(clearWatch).toHaveBeenCalledWith(7);
    expect(result.current.position).toBeNull();

    act(() => {
      vi.advanceTimersByTime(POSITION_REFRESH_MS * 3);
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(watchPosition).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("ortet vor Fahrtbeginn langsam und ab Fahrtbeginn schnell", async () => {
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
    expect(watchPosition).not.toHaveBeenCalled();
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(getCurrentPosition.mock.calls[0][2]).toMatchObject({
      enableHighAccuracy: true,
      maximumAge: 0,
    });
    expect(result.current.position).toMatchObject({ lon: 11.3, lat: 46.3 });

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
    expect(watchPosition).not.toHaveBeenCalled();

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

  it("ortet vor Fahrtbeginn nicht, wenn das Sheet geschlossen ist", async () => {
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

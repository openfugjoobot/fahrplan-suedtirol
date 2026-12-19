import { afterEach, describe, expect, test, vi } from "vitest";
import { CameraController, SETTLE_MS } from "../camera/controller";
import { centerForPoint } from "../camera/decision";
import type { Insets } from "../fitPadding";

const box = { width: 900, height: 700 };
const BOZEN = { lon: 11.358386, lat: 46.496637 };
const MERAN = { lon: 11.159, lat: 46.668 };

function makeMap(center: [number, number] = [11.0, 46.4], zoom = 10) {
  const state = {
    center,
    zoom,
    moving: false,
  };
  const apply = (options: {
    center: [number, number] | { lng: number; lat: number };
    zoom?: number;
  }) => {
    const c = options.center;
    state.center = Array.isArray(c) ? [c[0], c[1]] : [c.lng, c.lat];
    if (typeof options.zoom === "number") state.zoom = options.zoom;
    state.moving = false;
  };
  return {
    state,
    getCanvas: () => ({ clientWidth: box.width, clientHeight: box.height }),
    getZoom: () => state.zoom,
    getCenter: () => ({ lng: state.center[0], lat: state.center[1] }),
    getMinZoom: () => 0,
    getMaxZoom: () => 22,
    isMoving: () => state.moving,
    stop: vi.fn(() => {
      state.moving = false;
    }),
    setPadding: vi.fn(),
    easeTo: vi.fn(apply),
    flyTo: vi.fn(apply),
  };
}

function moves(map: ReturnType<typeof makeMap>) {
  return map.easeTo.mock.calls.length + map.flyTo.mock.calls.length;
}

function setup(options: { reduced?: boolean } = {}) {
  const map = makeMap();
  const insets: Insets = { left: 0, top: 0, bottom: 0 };
  const controller = new CameraController({
    map: map as never,
    getInsets: () => insets,
    reducedMotion: () => options.reduced ?? false,
  });
  return { map, insets, controller };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("CameraController", () => {
  test("Absichten aus demselben Render: hoehere Prioritaet gewinnt, eine Bewegung", () => {
    vi.useFakeTimers();
    const { map, controller } = setup();

    // Route (niedrig) zuerst, Fokus (hoeher) im selben Tick.
    controller.request({
      source: "route",
      kind: "points",
      points: [
        [MERAN.lon, MERAN.lat],
        [11.30, 46.55],
      ],
    });
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });
    vi.advanceTimersByTime(500);

    expect(moves(map)).toBe(1);
    const ziel = centerForPoint(BOZEN.lon, BOZEN.lat, box, { left: 0, top: 0, bottom: 0 }, 10);
    expect(map.state.center[0]).toBeCloseTo(ziel[0], 4);
    expect(map.state.center[1]).toBeCloseTo(ziel[1], 4);
  });

  test("niedrigere Prioritaet verdraengt eine hoehere ausstehende Absicht nicht", () => {
    vi.useFakeTimers();
    const { map, controller } = setup();
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });
    controller.request({
      source: "tripRun",
      kind: "points",
      points: [
        [MERAN.lon, MERAN.lat],
        [11.32, 46.54],
      ],
    });
    vi.advanceTimersByTime(500);
    expect(moves(map)).toBe(1);
    const ziel = centerForPoint(BOZEN.lon, BOZEN.lat, box, { left: 0, top: 0, bottom: 0 }, 10);
    expect(map.state.center[0]).toBeCloseTo(ziel[0], 4);
  });

  test("wartet auf stabile Raender und rechnet mit dem ENDSTAND", () => {
    vi.useFakeTimers();
    const { map, insets, controller } = setup();
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });

    // Das Sheet animiert: die Raender aendern sich noch waehrend des Wartens.
    vi.advanceTimersByTime(60);
    insets.bottom = 300;
    controller.setInsets(insets);
    vi.advanceTimersByTime(60);
    insets.bottom = 350;
    controller.setInsets(insets);
    expect(moves(map)).toBe(0);

    vi.advanceTimersByTime(500);
    expect(moves(map)).toBe(1);
    // Ziel mit dem ENDGUELTIGEN Rand (350) gerechnet, nicht mit 0 oder 300.
    const ziel = centerForPoint(BOZEN.lon, BOZEN.lat, box, { left: 0, top: 0, bottom: 350 }, 10);
    expect(map.state.center[0]).toBeCloseTo(ziel[0], 4);
    expect(map.state.center[1]).toBeCloseTo(ziel[1], 4);
  });

  test("dieselbe Absicht ein zweites Mal: Ziel steht schon, keine Bewegung", () => {
    vi.useFakeTimers();
    const { map, controller } = setup();
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });
    vi.advanceTimersByTime(SETTLE_MS + 50);
    expect(moves(map)).toBe(1);

    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });
    vi.advanceTimersByTime(500);
    expect(moves(map)).toBe(1);
  });

  test("Layoutwechsel: Ziel bleibt sichtbar -> nichts; Ziel verdeckt -> verschieben ohne Zoom", () => {
    vi.useFakeTimers();
    const { map, insets, controller } = setup();
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });
    vi.advanceTimersByTime(500);
    expect(moves(map)).toBe(1);
    const zoomVorher = map.state.zoom;

    // Kleines Sheet: Ziel bleibt im Blick.
    insets.bottom = 200;
    controller.setInsets(insets);
    vi.advanceTimersByTime(400);
    expect(moves(map)).toBe(1);

    // Grosses Sheet verdeckt den Halt: verschieben, Zoom bleibt.
    insets.bottom = 350;
    controller.setInsets(insets);
    vi.advanceTimersByTime(400);
    expect(moves(map)).toBe(2);
    expect(map.state.zoom).toBe(zoomVorher);
    // Nachziehen ohne Zoom ist ein Gleiten (easeTo), keine Fahrt.
    expect(map.flyTo).not.toHaveBeenCalled();
    expect(map.easeTo).toHaveBeenCalledTimes(2);
  });

  test("Bewegung reduzieren: easeTo mit Dauer 0 statt Fahrt", () => {
    vi.useFakeTimers();
    const { map, controller } = setup({ reduced: true });
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: 15 });
    vi.advanceTimersByTime(500);
    expect(map.flyTo).not.toHaveBeenCalled();
    expect(map.easeTo).toHaveBeenCalledTimes(1);
    const options = map.easeTo.mock.calls[0][0] as unknown as { duration: number };
    expect(options.duration).toBe(0);
  });

  test("neue Fahrt bricht eine laufende ab (map.stop)", () => {
    vi.useFakeTimers();
    const { map, controller } = setup();
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });
    vi.advanceTimersByTime(500);
    expect(moves(map)).toBe(1);

    map.state.moving = true;
    controller.request({ source: "focus", kind: "point", ...MERAN, zoom: null });
    vi.advanceTimersByTime(500);
    expect(map.stop).toHaveBeenCalled();
    expect(moves(map)).toBe(2);
  });
});

import { afterEach, describe, expect, test, vi } from "vitest";
import { CameraController } from "../camera/controller";
import { centerForPoint } from "../camera/decision";
import type { Insets } from "../fitPadding";

const box = { width: 900, height: 700 };
const BOZEN = { lon: 11.358386, lat: 46.496637 };
const MERAN = { lon: 11.159, lat: 46.668 };

/** Ein Tick: der Controller faehrt im naechsten Tick, nicht sofort. */
const TICK_MS = 16;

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
    flyTo: vi.fn(apply),
    easeTo: vi.fn(apply),
  };
}

function moves(map: ReturnType<typeof makeMap>) {
  return map.flyTo.mock.calls.length;
}

function setup() {
  const map = makeMap();
  const insets: Insets = { left: 0, top: 0, bottom: 0 };
  const controller = new CameraController({
    map: map as never,
    getInsets: () => insets,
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

  test("faehrt im naechsten Tick — keine Wartezeit auf stabile Raender", () => {
    /*
      Vorbild ist der Standort-Knopf: der startet die Fahrt im naechsten Frame.
      Frueher wartete der Controller hier 120–300 ms, damit mit dem Endstand
      der Raender gerechnet wird — das war bei jedem Tipp eine sichtbare Pause.
    */
    vi.useFakeTimers();
    const { map, controller } = setup();
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });

    vi.advanceTimersByTime(TICK_MS);
    expect(moves(map)).toBe(1);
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

  test("eine spaetere Rand-Aenderung wirkt beim Ausfuehren (Absicht wartet im Tick)", () => {
    vi.useFakeTimers();
    const { map, insets, controller } = setup();
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });

    // Blatt klappt auf, bevor der Tick laeuft: die Absicht rechnet mit dem neuen Rand.
    insets.bottom = 350;
    controller.setInsets(insets);
    vi.advanceTimersByTime(TICK_MS);

    expect(moves(map)).toBe(1);
    const ziel = centerForPoint(BOZEN.lon, BOZEN.lat, box, { left: 0, top: 0, bottom: 350 }, 10);
    expect(map.state.center[0]).toBeCloseTo(ziel[0], 4);
    expect(map.state.center[1]).toBeCloseTo(ziel[1], 4);
  });

  test("dieselbe Absicht ein zweites Mal: Ziel steht schon, keine Bewegung", () => {
    vi.useFakeTimers();
    const { map, controller } = setup();
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });
    vi.advanceTimersByTime(TICK_MS);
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
    // Auch das Nachziehen ist eine Fahrt mit derselben Stufe, kein Sprung.
    const nachziehen = map.flyTo.mock.calls[1][0] as unknown as { zoom: number };
    expect(nachziehen.zoom).toBe(zoomVorher);
  });

  test("Layoutwechsel zoomt nie: Verbindung wird nur verschoben", () => {
    /*
      Gemeldet 25.12.: Klappt ein Sheet auf, zoomte die Karte hinter dem Blatt
      erneut. Ursache war der Recheck — er rechnete den Fit mit den neuen
      Raendern und zoomte heraus. Jetzt bleibt der Massstab, nur die Mitte
      wandert.
    */
    vi.useFakeTimers();
    const { map, insets, controller } = setup();

    controller.request({
      source: "route",
      kind: "points",
      points: [
        [11.15, 46.5],
        [11.35, 47.1],
      ],
    });
    vi.advanceTimersByTime(500);
    expect(moves(map)).toBe(1);
    const zoomVorher = map.state.zoom;

    // Blatt aufgezogen: der sichtbare Streifen wird zu klein fuer die Strecke.
    insets.bottom = 350;
    controller.setInsets(insets);
    vi.advanceTimersByTime(400);

    expect(moves(map)).toBe(2);
    const nachziehen = map.flyTo.mock.calls[1][0] as unknown as { zoom: number };
    expect(nachziehen.zoom).toBe(zoomVorher);
    expect(map.state.zoom).toBe(zoomVorher);
  });

  test("Recheck waehrend einer Fahrt entscheidet erst nach dem Landen", () => {
    /*
      Beim Einpassen sprang die Karte „irgendwohin". Ursache
      war die Nachzieh-Regel, die 40 ms nach dem Start ueber die ZWISCHEN-
      stellung entschied — bei einer Fahrt mit Zoomunterschied liegt die sogar
      unter Start- und Zielstufe. Sie schrieb diese Stufe fest (Neumarkt–Melag
      landete bei z16 statt z8.7).
    */
    vi.useFakeTimers();
    const map = makeMap();
    const insets: Insets = { left: 0, top: 0, bottom: 0 };
    const controller = new CameraController({ map: map as never, getInsets: () => insets });

    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: 14 });
    vi.advanceTimersByTime(TICK_MS);
    expect(moves(map)).toBe(1);

    // Die Fahrt laeuft noch, da klappt das Blatt auf.
    map.state.moving = true;
    insets.bottom = 600;
    controller.setInsets(insets);
    vi.advanceTimersByTime(400);

    // Keine Entscheidung ueber die Zwischenstellung, solange gefahren wird.
    expect(moves(map)).toBe(1);

    // Fahrt landet: erst jetzt darf nachgezogen werden — auf DERSELBEN Stufe.
    map.state.moving = false;
    vi.advanceTimersByTime(300);
    expect(moves(map)).toBe(2);
    const nachziehen = map.flyTo.mock.calls[1][0] as unknown as { zoom: number };
    expect(nachziehen.zoom).toBe(14);
  });

  test("setzt kein essential — MapLibre beachtet reduzierte Bewegung selbst", () => {
    vi.useFakeTimers();
    const { map, controller } = setup();
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: 15 });
    vi.advanceTimersByTime(500);

    expect(map.easeTo).not.toHaveBeenCalled();
    const options = map.flyTo.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(options).not.toHaveProperty("essential");
    expect(options).not.toHaveProperty("maxDuration");
  });

  test("neue Absicht fuehrt eine zweite Fahrt aus (flyTo stoppt die laufende selbst)", () => {
    vi.useFakeTimers();
    const { map, controller } = setup();
    controller.request({ source: "focus", kind: "point", ...BOZEN, zoom: null });
    vi.advanceTimersByTime(500);
    expect(moves(map)).toBe(1);

    map.state.moving = true;
    controller.request({ source: "focus", kind: "point", ...MERAN, zoom: null });
    vi.advanceTimersByTime(500);
    expect(moves(map)).toBe(2);
  });
});

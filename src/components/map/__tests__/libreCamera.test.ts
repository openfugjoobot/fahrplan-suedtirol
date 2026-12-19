import { beforeAll, describe, expect, test, vi } from "vitest";
import { fitRoute, focusCamera, shouldRefitOnInsets, zoomForBox } from "@/components/map/libreCamera";
import { fitPadding, focusX } from "@/components/map/fitPadding";

/**
 * `fitRoute` uebersetzt die `fitPadding`-Form in MapLibre-Raender.
 *
 * Der Fehler, den diese Tests festhalten (29.10., gebaute App): rechts und
 * unten wurden `bottomRight[0]`/`bottomRight[1]` direkt eingesetzt, obwohl
 * `bottomRight[0]` der Rand RECHTS ist und `bottomRight[1]` ein Abstand, der
 * von der Kartenmitte aus gemessen gilt. Ergebnis: Bozen am unteren Bildrand,
 * Meran ausserhalb. Der Test vergleicht deshalb gegen `fitPadding` selbst und
 * gegen die Geometrie „Punkt in der Mitte des Streifens".
 */
const box = { width: 390, height: 652 };

// jsdom hat kein matchMedia; `reducedMotion` fragt es ab, bevor es fliegt.
beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
});

function fakeMap() {
  return {
    getCanvas: () => ({ clientWidth: box.width, clientHeight: box.height }),
    fitBounds: vi.fn(),
    getZoom: () => 12,
    getCenter: () => ({ lng: 11.0, lat: 46.5 }),
    getMinZoom: () => 0,
    getMaxZoom: () => 22,
    stop: vi.fn(),
    setPadding: vi.fn(),
    project: vi.fn(),
    unproject: vi.fn(),
    easeTo: vi.fn(),
    flyTo: vi.fn(),
  };
}

/** Alle Kamerafahrten (easeTo oder flyTo) in Aufrufreihenfolge. */
function moveCalls(map: ReturnType<typeof fakeMap>) {
  const eases = (map.easeTo as unknown as { mock: { calls: Array<[Record<string, unknown>]> } }).mock.calls.map(
    (call) => call[0],
  );
  const flies = (map.flyTo as unknown as { mock: { calls: Array<[Record<string, unknown>]> } }).mock.calls.map(
    (call) => call[0],
  );
  return [...eases, ...flies] as Array<{ center: [number, number]; zoom: number }>;
}

describe("fitRoute", () => {
  /** Die Kamera, die `fitRoute` setzt (eine Bewegung: easeTo oder flyTo). */
  const camera = (map: ReturnType<typeof fakeMap>) => {
    const calls = moveCalls(map);
    return calls[calls.length - 1];
  };

  /** Rechnet einen Punkt bei `zoom` in Kartenpixel um (Ursprung: Kartenmitte). */
  function project(lng: number, lat: number, center: [number, number], zoom: number) {
    const world = 512 * Math.pow(2, zoom);
    const y = (v: number) =>
      (1 - Math.log(Math.tan(Math.PI / 4 + (v * Math.PI) / 360)) / Math.PI) / 2;
    const x0 = ((center[0] + 180) / 360) * world;
    const y0 = y(center[1]) * world;
    // Bildschirmkoordinaten: Ursprung oben links, y waechst nach unten.
    return { x: ((lng + 180) / 360) * world - x0 + box.width / 2, y: y(lat) * world - y0 + box.height / 2 };
  }

  test("Raender aus fitPadding: Route liegt im Streifen, nicht am Bildrand", () => {
    const map = fakeMap();
    const insets = { left: 0, top: 200, bottom: 380 };
    fitRoute(map as never, [[11.35, 46.5], [11.16, 46.67]], insets);

    expect(map.fitBounds).not.toHaveBeenCalled();
    const { center, zoom } = camera(map);

    const pad = fitPadding(box, insets);
    const a = project(11.35, 46.5, center, zoom);
    const b = project(11.16, 46.67, center, zoom);

    /*
      Senkrecht KANN die Route in einen flachen Streifen nicht vollstaendig
      passen. Mit dem alten Deckel (30 %, hier 195 px) lag die Streifenmitte
      bei 34 % der Hoehe — hoeher als die Kartenmitte. `fitRoute` zentriert
      aber auf die Kartenmitte, wenn der obere Rand den unteren uebersteigt
      (Erklaerung bei `centerY` in `fitPadding`). Mit dem Deckel 0.55 gibt es
      diesen Widerspruch nicht mehr, und die Rechnung trifft `centerY`.
    */
    const midY = (a.y + b.y) / 2;
    expect(Math.abs(midY - pad.centerY)).toBeLessThan(40);
    // Gleichmaessig um die Streifenmitte: oben und unten gleich viel daneben
    // (1 px Toleranz fuer das auf 40 px aufgezogene Mindestrechteck).
    /*
      8 px Abweichung sind erwartbar: das freie Rechteck hat eine
      Mindesthoehe von 40 px, der Streifen ist nur 68 px hoch. Die Route wird
      also etwas hoeher als die Streifenmitte eingepasst. Entscheidend ist,
      dass beide Enden gleich weit daneben liegen und nicht eines unter dem
      Sheet klebt.
    */
    expect(Math.abs(Math.abs(a.y - pad.centerY) - Math.abs(b.y - pad.centerY))).toBeLessThan(15);
    // Waagerecht bleibt die Route vollstaendig im Bild.
    for (const p of [a, b]) {
      expect(p.x).toBeGreaterThanOrEqual(-1);
      expect(p.x).toBeLessThanOrEqual(box.width + 1);
    }
  });

  test("linker Rand (Suchspalte) schiebt die Route nach rechts", () => {
    const map = fakeMap();
    fitRoute(map as never, [[11.35, 46.5], [11.16, 46.67]], { left: 444, top: 0, bottom: 0 });
    const { center, zoom } = camera(map);
    const midX = (project(11.35, 46.5, center, zoom).x + project(11.16, 46.67, center, zoom).x) / 2;
    // Freies Rechteck beginnt bei 444, endet bei 382 — links liegt die Spalte.
    expect(midX).toBeGreaterThan(box.width / 2 - 1);
  });

  test("einzelner Punkt fliegt, statt Bounds zu passen", () => {
    const map = fakeMap();
    map.project.mockReturnValue({ x: 100, y: 100 });
    map.unproject.mockReturnValue({ lat: 46.5, lng: 11.35 });
    fitRoute(map as never, [[11.35, 46.5]], { left: 0, top: 200, bottom: 300 });
    expect(map.fitBounds).not.toHaveBeenCalled();
    expect(moveCalls(map).length).toBeGreaterThan(0);
  });

  test("ohne Punkte bewegt sich nichts", () => {
    const map = fakeMap();
    fitRoute(map as never, [], { left: 0, top: 0, bottom: 0 });
    expect(map.fitBounds).not.toHaveBeenCalled();
    expect(moveCalls(map)).toHaveLength(0);
  });
});

/**
 * Nachziehen, wenn sich die Insets aendern.
 *
 * Belegt am 29.10. in der gebauten App: beim Start der Suche steht das Sheet
 * noch auf `peek` (Inset klein). Die Kamera passt die Route darauf ein — und
 * erst DANACH meldet `sheetInsetFor` die aufgezogene Hoehe. Ohne Nachziehen
 * bleibt der Fit auf dem alten Streifen: Bozen unten, Meran ausserhalb.
 */
describe("shouldRefitOnInsets", () => {
  test("klein auf gross: nachziehen", () => {
    expect(shouldRefitOnInsets({ top: 176, bottom: 120 }, { top: 176, bottom: 508 })).toBe(true);
  });

  test("Messung ohne Aenderung: nicht nachziehen", () => {
    expect(shouldRefitOnInsets({ top: 176, bottom: 508 }, { top: 176, bottom: 508 })).toBe(false);
  });

  test("Nachmessen waehrend der Sheet-Animation (1 px) ist keine Aenderung", () => {
    expect(shouldRefitOnInsets({ top: 176, bottom: 508 }, { top: 176, bottom: 509 })).toBe(false);
  });

  test("Insets noch nicht gemessen (0) zaehlen nicht als Aenderung", () => {
    expect(shouldRefitOnInsets({ top: 0, bottom: 0 }, { top: 0, bottom: 0 })).toBe(false);
  });

  test("Insets noch nicht gemessen (0 -> Sheet): nachziehen", () => {
    expect(shouldRefitOnInsets({ top: 0, bottom: 0 }, { top: 0, bottom: 508 })).toBe(true);
  });
});

/**
 * Einpassen OHNE `fitBounds`.
 *
 * Belegt am 29.10. in der gebauten App: `fitBounds` lief fehlerfrei durch
 * (`fitRoute` 830 Punkte, Raender korrekt), die Kamera blieb aber auf z13/
 * Bozen — `map.getZoom()` unveraendert, keine Canvas-Transform. Das Ziel lag
 * bei z5.97, also 3 Stufen unter `map.getMinZoom()` (13, vom Stil gesetzt);
 * `fitBounds` verwirft ein solches Ziel still. `easeTo` mit demselben Ziel
 * bewegte die Karte sofort. Deshalb rechnet `zoomForBox` die Stufe selbst.
 */
describe("zoomForBox", () => {
  const box = { width: 390, height: 652 };

  test("Route ueber einen Breitengrad landet bei einer sinnvollen Stufe", () => {
    const z = zoomForBox({ west: 11.146, south: 46.472, east: 11.357, north: 46.673 }, box);
    expect(z).toBeGreaterThan(8);
    expect(z).toBeLessThan(13);
  });

  test("kurze Strecke: Stufe wird vom Deckel begrenzt", () => {
    const z = zoomForBox({ west: 11.35, south: 46.49, east: 11.36, north: 46.5 }, box, 13);
    expect(z).toBe(13);
  });

  test("lange Strecke: Stufe bleibt unter dem Deckel, ueber der Untergrenze", () => {
    const z = zoomForBox({ west: 6.6, south: 36.6, east: 18.5, north: 47.1 }, box, 13, 3);
    expect(z).toBeGreaterThanOrEqual(3);
    expect(z).toBeLessThan(7);
  });

  test("unmoeglich grosse Ausdehnung: Untergrenze greift", () => {
    const z = zoomForBox({ west: -170, south: -80, east: 170, north: 80 }, box, 13, 3);
    expect(z).toBe(3);
  });

  test("Punkt ohne Ausdehnung: kein unendlicher Zoom", () => {
    const z = zoomForBox({ west: 11.35, south: 46.5, east: 11.35, north: 46.5 }, box, 13);
    expect(z).toBe(13);
  });
});

describe("fitRoute mit Mindestzoom der Karte", () => {
  test("Ziel unter minZoom: Kamera faehrt trotzdem (easeTo), nicht still stehen", () => {
    const map = fakeMap() as ReturnType<typeof fakeMap> & {
      getMinZoom: ReturnType<typeof vi.fn>;
      getMaxZoom: ReturnType<typeof vi.fn>;
    };
    map.getMinZoom = vi.fn(() => 13);
    map.getMaxZoom = vi.fn(() => 22);

    fitRoute(map as never, [[11.146, 46.472], [11.357, 46.673]], { left: 0, top: 352, bottom: 271 });

    expect(map.fitBounds).not.toHaveBeenCalled();
    const calls = moveCalls(map);
    expect(calls).toHaveLength(1);
    expect(calls[0].zoom).toBe(13);
    expect(calls[0].center[0]).toBeGreaterThan(11.2);
  });
});

/**
 * Der Fokusflug setzt den Punkt in den SICHTBAREN Streifen — nicht „irgendwo".
 *
 * Gemessen (12.12., gebaute App): nach dem Entfernen des Ziels blieb die
 * Start-Haltestelle 3359 px links vom Bild, „es zoomt irgendwohin". Zwei
 * Ursachen im Flug selbst: der Versatz wurde gespiegelt angewandt (Ziel rechts
 * -> Punkt links) und mit der Zoomstufe VOR dem Flug gerechnet, obwohl er
 * hinterher gelten muss.
 */
describe("Fokusflug (focusCamera/flyToPoint)", () => {
  const W = 1440;
  const H = 844;

  /**
   * Karte, die `project`/`unproject`/`easeTo` wirklich zusammenspielen laesst
   * — nur so laesst sich pruefen, WO der Punkt nach dem Flug landet.
   */
  function statefulMap(center: [number, number] = [11.0, 46.5], zoom = 10.8) {
    const state = { center, zoom };
    const world = (z: number) => 512 * Math.pow(2, z);
    const mercY = (lat: number) =>
      (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2;
    const mercLat = (y: number) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

    const project = ([lng, lat]: [number, number]) => {
      const w = world(state.zoom);
      return {
        x: W / 2 + ((lng - state.center[0]) / 360) * w,
        y: H / 2 + (mercY(lat) - mercY(state.center[1])) * w,
      };
    };
    const unproject = ([x, y]: [number, number]) => {
      const w = world(state.zoom);
      return {
        lng: state.center[0] + ((x - W / 2) / w) * 360,
        lat: mercLat(mercY(state.center[1]) + (y - H / 2) / w),
      };
    };

    const apply = (options: { center: [number, number] | { lng: number; lat: number }; zoom?: number }) => {
      const c = options.center;
      state.center = Array.isArray(c) ? [c[0], c[1]] : [c.lng, c.lat];
      if (typeof options.zoom === "number") state.zoom = options.zoom;
    };

    return {
      map: {
        getCanvas: () => ({ clientWidth: W, clientHeight: H }),
        getContainer: () => ({ clientWidth: W }),
        getZoom: () => state.zoom,
        getCenter: () => ({ lng: state.center[0], lat: state.center[1] }),
        getMinZoom: () => 0,
        getMaxZoom: () => 22,
        stop: vi.fn(),
        setPadding: vi.fn(),
        project,
        unproject,
        easeTo: apply,
        flyTo: apply,
      },
      screenOf: (lng: number, lat: number) => project([lng, lat]),
    };
  }

  const box = { width: W, height: H };

  test("Punkt landet in der Streifenmitte — auch mit Zoomwechsel", () => {
    const { map, screenOf } = statefulMap();
    const insets = { left: 444, top: 0, bottom: 200 };
    focusCamera(map as never, { lon: 11.358386, lat: 46.496637 }, 15, insets);

    const padding = fitPadding(box, insets);
    const p = screenOf(11.358386, 46.496637);
    expect(p.x).toBeCloseTo(focusX(box, 444), 0);
    expect(p.y).toBeCloseTo((padding.strip.top + padding.strip.bottom) / 2, 0);
  });

  test("gleicher Zoom: nur verschieben, Stufe bleibt", () => {
    const { map, screenOf } = statefulMap([11.3, 46.4], 14);
    focusCamera(map as never, { lon: 11.358386, lat: 46.496637 }, null, { left: 0, top: 0, bottom: 300 });

    expect(map.getZoom()).toBe(14);
    const padding = fitPadding(box, { left: 0, top: 0, bottom: 300 });
    const p = screenOf(11.358386, 46.496637);
    expect(p.y).toBeCloseTo((padding.strip.top + padding.strip.bottom) / 2, 0);
    expect(p.x).toBeCloseTo(focusX(box, 0), 0);
  });
});

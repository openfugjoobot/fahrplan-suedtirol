import { beforeAll, describe, expect, test, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

import { useMapFocus } from "../useMapFocus";
import { createCameraController } from "../../camera/controller";
import { projectPixel } from "../../camera/geometry";

/**
 * Der Haltestellen-Fokus laeuft ueber den Kamera-Controller.
 *
 * Belegt: derselbe Fokus wird nicht doppelt gefahren, solange er gesetzt
 * bleibt; nach Layoutwechsel wird nur nachgezogen, wenn das Ziel wirklich
 * aus dem sichtbaren Streifen faellt — und dann ohne Zoom.
 */

const WIDTH = 900;
const HEIGHT = 700;
const START = "11.358386,46.496637";
const TOKEN = "stop:66000468";
const insets = { left: 0, top: 0, bottom: 0 };

/** Fokus-Anforderung: Punkt und Schluessel, beide koennen leer sein. */
type FocusProps = { point: string | null; token: string | null };

const erstmals: FocusProps = { point: START, token: TOKEN };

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
  const state = { center: [11.0, 46.5] as [number, number], zoom: 12 };
  const apply = (options: {
    center: [number, number] | { lng: number; lat: number };
    zoom?: number;
  }) => {
    const c = options.center;
    state.center = Array.isArray(c) ? [c[0], c[1]] : [c.lng, c.lat];
    if (typeof options.zoom === "number") state.zoom = options.zoom;
  };
  return {
    state,
    getCanvas: () => ({ clientWidth: WIDTH, clientHeight: HEIGHT }),
    getContainer: () => ({ clientWidth: WIDTH }),
    getZoom: () => state.zoom,
    getCenter: () => ({ lng: state.center[0], lat: state.center[1] }),
    getMinZoom: () => 0,
    getMaxZoom: () => 22,
    isMoving: () => false,
    stop: vi.fn(),
    setPadding: vi.fn(),
    easeTo: vi.fn(apply),
    flyTo: vi.fn(apply),
  };
}

/** Anzahl der Kamerafahrten, die der Fokus ausgeloest hat. */
const flights = (map: ReturnType<typeof fakeMap>) =>
  map.easeTo.mock.calls.length + map.flyTo.mock.calls.length;

/** Letzte Kamerafahrt als Optionen. */
function lastMove(map: ReturnType<typeof fakeMap>) {
  const eases = map.easeTo.mock.calls as unknown as Array<[Record<string, unknown>]>;
  const flies = map.flyTo.mock.calls as unknown as Array<[Record<string, unknown>]>;
  const alle = [...eases, ...flies];
  return alle[alle.length - 1]?.[0] as
    | { center: [number, number]; zoom: number; duration?: number }
    | undefined;
}

function renderFocus(
  map: ReturnType<typeof fakeMap>,
  initialProps: FocusProps = erstmals,
  options: { insets: typeof insets; onFocusDone?: () => void } = { insets },
) {
  const liveInsets = { ...options.insets };
  const camera = createCameraController(map as never, () => liveInsets);
  const rendered = renderHook(
    (props: FocusProps) =>
      useMapFocus(map as never, props.point, props.token, {
        camera,
        insets: liveInsets,
        onFocusDone: options.onFocusDone,
      }),
    { initialProps },
  );
  return { ...rendered, camera, liveInsets };
}

function settle(ms = 500) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("useMapFocus", () => {
  test("fliegt zurueck zur Haltestelle, wenn der Fokus zwischendurch aufgehoben war", () => {
    vi.useFakeTimers();
    try {
      const map = fakeMap();
      const { rerender } = renderFocus(map);
      settle();
      expect(flights(map)).toBe(1);

      // Verbindungssuche: kein Haltestellen-Fokus mehr (die Route hat Vorrang).
      rerender({ point: null, token: null });
      settle();
      expect(flights(map)).toBe(1);

      // Die Karte steht inzwischen woanders (Route). Ziel entfernt: dieselbe
      // Haltestelle wie zuvor — der Fokus muss wieder fahren.
      map.state.center = [11.0, 46.5];
      map.state.zoom = 11;
      rerender(erstmals);
      settle();
      expect(flights(map)).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  test("wiederholt den Fokus nicht, solange dieselbe Haltestelle gesetzt bleibt", () => {
    vi.useFakeTimers();
    try {
      const map = fakeMap();
      const { rerender } = renderFocus(map);
      settle();
      // Reines Neu-Rendern (Prop-Update, Sheet zieht auf) darf nicht erneut fliegen.
      rerender(erstmals);
      rerender(erstmals);
      settle();
      expect(flights(map)).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test("meldet den verbrauchten Fokus an den Aufrufer", () => {
    const map = fakeMap();
    const onFocusDone = vi.fn();
    renderFocus(map, erstmals, { insets, onFocusDone });
    expect(onFocusDone).toHaveBeenCalledTimes(1);
  });

  test("zieht nach, wenn das Blatt den Halt verdeckt — ohne Zoom", () => {
    vi.useFakeTimers();
    try {
      const map = fakeMap();
      const { camera, liveInsets } = renderFocus(map);
      settle();
      expect(flights(map)).toBe(1);
      const zoomVorher = map.state.zoom;

      // Blatt klappt hoch und verdeckt die untere Haelfte der Karte.
      liveInsets.bottom = 350;
      act(() => {
        camera.setInsets(liveInsets);
      });
      settle(400);

      expect(flights(map)).toBe(2);
      const move = lastMove(map);
      expect(move?.zoom).toBe(zoomVorher);

      // Punkt liegt jetzt im sichtbaren Streifen (oben, ueber dem Blatt).
      const p = projectPixel(
        11.358386,
        46.496637,
        { center: map.state.center, zoom: map.state.zoom },
        { width: WIDTH, height: HEIGHT },
      );
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(HEIGHT - 350);
    } finally {
      vi.useRealTimers();
    }
  });

  test("holt die Kamera nicht zurueck, solange das Ziel sichtbar bleibt", () => {
    vi.useFakeTimers();
    try {
      const map = fakeMap();
      const { camera, liveInsets } = renderFocus(map);
      settle();
      expect(flights(map)).toBe(1);

      // Kleines Sheet unten: der fokussierte Punkt bleibt sichtbar.
      liveInsets.bottom = 200;
      act(() => {
        camera.setInsets(liveInsets);
      });
      settle(400);
      expect(flights(map)).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

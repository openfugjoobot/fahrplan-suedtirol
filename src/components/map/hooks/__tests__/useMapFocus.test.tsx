import { beforeAll, describe, expect, test, vi } from "vitest";
import { renderHook } from "@testing-library/react";

import { useMapFocus } from "../useMapFocus";

/**
 * Der Haltestellen-Fokus darf sich nicht merken, WO er war, sondern muss
 * jedes Mal fliegen, wenn die Ansicht ihn neu anfordert.
 *
 * Gemessen (12.12.): Start gewaehlt (Kamera faehrt zur Haltestelle), Ziel
 * gesucht (Route verdrängt den Fokus), Ziel wieder entfernt — die Kamera blieb
 * auf der Route stehen. `lastFocusRef` hielt den Schluessel `stop:<id>` von der
 * ersten Wahl, und der Effekt stieg beim Zurueckkommen auf denselben Schluessel
 * aus. Statt `z15` auf der Start-Haltestelle blieb `z10.8` auf der Route.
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
  return {
    getCanvas: () => ({ clientWidth: WIDTH, clientHeight: HEIGHT }),
    getContainer: () => ({ clientWidth: WIDTH }),
    getZoom: () => 12,
    setPadding: vi.fn(),
    project: vi.fn(() => ({ x: 100, y: 100 })),
    unproject: vi.fn(() => ({ lng: 11.35, lat: 46.5 })),
    easeTo: vi.fn(),
  };
}

/** Anzahl der Kamerafahrten, die der Fokus ausgeloest hat. */
const flights = (map: ReturnType<typeof fakeMap>) => map.easeTo.mock.calls.length;

function renderFocus(
  map: ReturnType<typeof fakeMap>,
  initialProps: FocusProps = erstmals,
  options: { insets: typeof insets; onFocusDone?: () => void } = { insets },
) {
  return renderHook(
    (props: FocusProps) => useMapFocus(map as never, props.point, props.token, options),
    { initialProps },
  );
}

describe("useMapFocus", () => {
  test("fliegt zurueck zur Haltestelle, wenn der Fokus zwischendurch aufgehoben war", () => {
    const map = fakeMap();
    const { rerender } = renderFocus(map);
    expect(flights(map)).toBe(1);

    // Verbindungssuche: kein Haltestellen-Fokus mehr (die Route hat Vorrang).
    rerender({ point: null, token: null });
    expect(flights(map)).toBe(1);

    // Ziel entfernt: dieselbe Haltestelle wie zuvor — die Kamera muss hin.
    rerender(erstmals);
    expect(flights(map)).toBe(2);
  });

  test("wiederholt den Fokus nicht, solange dieselbe Haltestelle gesetzt bleibt", () => {
    const map = fakeMap();
    const { rerender } = renderFocus(map);
    // Reines Neu-Rendern (Prop-Update, Sheet zieht auf) darf nicht erneut fliegen.
    rerender(erstmals);
    rerender(erstmals);
    expect(flights(map)).toBe(1);
  });

  test("meldet den verbrauchten Fokus an den Aufrufer", () => {
    const map = fakeMap();
    const onFocusDone = vi.fn();
    renderFocus(map, erstmals, { insets, onFocusDone });
    expect(onFocusDone).toHaveBeenCalledTimes(1);
  });
});

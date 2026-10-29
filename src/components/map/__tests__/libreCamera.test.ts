import { beforeAll, describe, expect, test, vi } from "vitest";
import { fitRoute } from "@/components/map/libreCamera";
import { fitPadding } from "@/components/map/fitPadding";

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
    project: vi.fn(),
    unproject: vi.fn(),
    easeTo: vi.fn(),
  };
}

describe("fitRoute", () => {
  test("linker Rand kommt aus topLeft, rechter aus bottomRight[0]", () => {
    const map = fakeMap();
    fitRoute(map as never, [[11.35, 46.5], [11.16, 46.67]], { left: 0, top: 200, bottom: 300 });

    expect(map.fitBounds).toHaveBeenCalledTimes(1);
    const options = map.fitBounds.mock.calls[0][1];

    const pad = fitPadding(box, { left: 0, top: 200, bottom: 300 });
    expect(options.padding.left).toBe(pad.topLeft[0]);
    expect(options.padding.top).toBe(pad.topLeft[1]);
    expect(options.padding.right).toBe(pad.bottomRight[0]);
    expect(options.padding.bottom).toBe(pad.bottomRight[1]);
  });

  test("die Route landet im Streifen zwischen Maske und Sheet, nicht am Bildrand", () => {
    const map = fakeMap();
    const insets = { left: 0, top: 200, bottom: 380 };
    fitRoute(map as never, [[11.35, 46.5], [11.16, 46.67]], insets);

    const { padding, maxZoom } = map.fitBounds.mock.calls[0][1];
    const pad = fitPadding(box, insets);
    /*
      Die Geometrie, die MapLibre aus den Raendern baut:
      Rechteck = (left, top) .. (width - right, height - bottom).
      Ein symmetrischer Rand oben/unten haelt die Mitte — wenn das Rechteck
      aber durch die Deckelung des unteren Randes (`MAX_BOTTOM_SHARE`)
      zusammenfaellt, zieht MapLibre es NICHT wieder auf die Streifenmitte.
      Genau deshalb wird der untere Rand in `fitPadding` bis zur
      Streifenmitte aufgezogen: das Rechteck ist dann symmetrisch um
      `centerY`.
    */
    const rectTop = padding.top;
    const rectBottom = box.height - padding.bottom;
    const rectCenterY = (rectTop + rectBottom) / 2;

    expect(rectBottom).toBeGreaterThan(rectTop + 40);
    /*
      Symmetrie um die Streifenmitte: `bottom = height - centerY` haelt den
      Abstand von der Unterkante gleich dem von der Oberkante, solange
      `top <= centerY` bleibt. Genau das war vorher kaputt — mit `top`=204 und
      einem Boden bis zur Bildkante landete die Route unten.
    */
    expect(Math.abs(rectCenterY - pad.centerY)).toBeLessThanOrEqual(1);

    const fitBoxCenterX = padding.left + (box.width - padding.left - padding.right) / 2;
    expect(fitBoxCenterX).toBeCloseTo(box.width / 2, 0);

    // Der untere Rand darf das Sheet nicht bis zur Bildkante hochziehen.
    expect(padding.bottom).toBeLessThan(box.height / 2);
    expect(maxZoom).toBeGreaterThan(0);
  });

  test("einzelner Punkt fliegt, statt Bounds zu passen", () => {
    const map = fakeMap();
    map.project.mockReturnValue({ x: 100, y: 100 });
    map.unproject.mockReturnValue({ lat: 46.5, lng: 11.35 });
    fitRoute(map as never, [[11.35, 46.5]], { left: 0, top: 200, bottom: 300 });
    expect(map.fitBounds).not.toHaveBeenCalled();
    expect(map.easeTo).toHaveBeenCalled();
  });

  test("ohne Punkte bewegt sich nichts", () => {
    const map = fakeMap();
    fitRoute(map as never, [], { left: 0, top: 0, bottom: 0 });
    expect(map.fitBounds).not.toHaveBeenCalled();
    expect(map.easeTo).not.toHaveBeenCalled();
  });
});

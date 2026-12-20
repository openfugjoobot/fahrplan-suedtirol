import { describe, expect, test } from "vitest";
import {
  LEG_MAX_ZOOM,
  ROUTE_MARGIN,
  ROUTE_MAX_ZOOM,
  centerForBounds,
  centerForPoint,
  decisionForPoint,
  decisionForPoints,
  routeFitBox,
  type CameraMove,
} from "../camera/decision";
import { boundsOf, type CameraPose } from "../camera/geometry";
import { fitPadding, type Box, type Insets } from "../fitPadding";

const box: Box = { width: 900, height: 700 };
const insets: Insets = { left: 0, top: 0, bottom: 0 };
const NO_INSETS: Insets = { left: 0, top: 0, bottom: 0 };

function zoomOf(move: CameraMove): number | null {
  return move.kind === "none" ? null : move.zoom;
}

describe("decisionForPoint", () => {
  const point = { lon: 11.358386, lat: 46.496637 };

  test("Punkt sitzt schon mittig auf der Stufe: keine Bewegung", () => {
    const pose: CameraPose = {
      center: centerForPoint(point.lon, point.lat, box, insets, 14),
      zoom: 14,
    };
    const move = decisionForPoint(pose, point, box, insets, { zoom: 14 });
    expect(move).toEqual({ kind: "none" });
  });

  test("nie grundlos herauszoomen: naeher dran als der Fokus-Zoom bleibt", () => {
    const pose: CameraPose = {
      center: centerForPoint(point.lon, point.lat, box, insets, 16),
      zoom: 16,
    };
    const move = decisionForPoint(pose, point, box, insets, { zoom: 15 });
    expect(move.kind).toBe("none");

    // Auch wenn die Karte woanders steht: der Zoom bleibt 16, nur verschieben.
    const weg: CameraPose = { center: [11.2, 46.4], zoom: 16 };
    const pan = decisionForPoint(weg, point, box, insets, { zoom: 15 });
    expect(pan.kind).toBe("ease");
    expect(zoomOf(pan)).toBe(16);
  });

  test("weiter Weg mit Zoomwechsel ist eine Fahrt (flyTo)", () => {
    const pose: CameraPose = { center: [11.0, 46.4], zoom: 10 };
    const move = decisionForPoint(pose, point, box, insets, { zoom: 15 });
    expect(move.kind).toBe("fly");
    expect(zoomOf(move)).toBe(15);
  });

  test("kleine Verschiebung mit kleiner Zoomkorrektur gleitet (easeTo, 280-340 ms)", () => {
    const pose: CameraPose = {
      center: centerForPoint(point.lon, point.lat, box, insets, 14),
      zoom: 14,
    };
    const move = decisionForPoint(pose, point, box, insets, { zoom: 14.4 });
    expect(move.kind).toBe("ease");
    if (move.kind === "ease") {
      expect(move.duration).toBeGreaterThanOrEqual(280);
      expect(move.duration).toBeLessThanOrEqual(340);
    }
    expect(zoomOf(move)).toBeCloseTo(14.4, 2);
  });

  test("reine Verschiebung ohne Zoom: easeTo mit gleicher Stufe", () => {
    const pose: CameraPose = { center: [11.35, 46.49], zoom: 13 };
    const move = decisionForPoint(pose, point, box, insets, { zoom: null });
    expect(move.kind).toBe("ease");
    expect(zoomOf(move)).toBe(13);
  });

  test("Bewegung reduzieren: Position springt (duration 0)", () => {
    const pose: CameraPose = { center: [11.0, 46.4], zoom: 10 };
    const move = decisionForPoint(pose, point, box, insets, { zoom: 15, reduced: true });
    expect(move.kind).toBe("ease");
    if (move.kind === "ease") expect(move.duration).toBe(0);
  });

  test("sichtbarer Streifen beruecksichtigt die Suchspalte links", () => {
    const left: Insets = { left: 444, top: 0, bottom: 0 };
    const pose: CameraPose = {
      center: centerForPoint(point.lon, point.lat, box, left, 14),
      zoom: 14,
    };
    const move = decisionForPoint(pose, point, box, left, { zoom: 14 });
    expect(move.kind).toBe("none");
    // Die Zielmitte liegt rechts der Kartenmitte.
    expect(pose.center[0]).toBeLessThan(point.lon);
  });
});

describe("decisionForPoints (Route, Etappe, Fahrspur)", () => {
  // Kurze Strecke (Stadtfahrt): zFit ~ 14.5, Deckel fuer Route 13.
  const stadt: Array<[number, number]> = [
    [11.336, 46.497],
    [11.363, 46.497],
  ];

  test("passt die Route schon, bleibt der Zoom — auch ueber dem Deckel", () => {
    const bounds = boundsOf(stadt)!;
    // zFit ~14.5, wir stehen bei 14: Route passt, Zoom liegt ueber dem
    // Deckel 13 — trotzdem kein Herauszoomen.
    const pose: CameraPose = {
      center: centerForBounds(bounds, box, insets, 14),
      zoom: 14,
    };
    const move = decisionForPoints(pose, stadt, box, insets, { zoomCap: ROUTE_MAX_ZOOM });
    expect(move).toEqual({ kind: "none" });
  });

  test("zu grosser Ausschnitt: nur so weit herauszoomen, wie noetig (nicht auf den Deckel)", () => {
    const pose: CameraPose = {
      center: centerForBounds(boundsOf(stadt)!, box, insets, 18),
      zoom: 18,
    };
    const move = decisionForPoints(pose, stadt, box, insets, { zoomCap: ROUTE_MAX_ZOOM });
    expect(move.kind).toBe("fly");
    const z = zoomOf(move)!;
    expect(z).toBeGreaterThan(14);
    expect(z).toBeLessThan(15);
  });

  test("weit herausgezoomt: hinein bis zum Deckel", () => {
    const pose: CameraPose = { center: [11.35, 46.5], zoom: 10 };
    const move = decisionForPoints(pose, stadt, box, insets, { zoomCap: ROUTE_MAX_ZOOM });
    expect(move.kind).toBe("fly");
    expect(zoomOf(move)).toBe(ROUTE_MAX_ZOOM);
  });

  test("halbe Zoomstufe daneben und schon sichtbar: kein Zucken", () => {
    const bounds = boundsOf(stadt)!;
    const pose: CameraPose = {
      center: centerForBounds(bounds, box, insets, 12.8),
      zoom: 12.8,
    };
    const move = decisionForPoints(pose, stadt, box, insets, { zoomCap: ROUTE_MAX_ZOOM });
    expect(move.kind).toBe("none");
  });

  test("Route passt, aber die Karte steht woanders: nur verschieben, gleicher Zoom", () => {
    const pose: CameraPose = { center: [11.15, 46.6], zoom: 14 };
    const move = decisionForPoints(pose, stadt, box, insets, { zoomCap: ROUTE_MAX_ZOOM });
    expect(move.kind).toBe("ease");
    expect(zoomOf(move)).toBe(14);
  });

  test("Etappe darf naeher heran als die ganze Route", () => {
    const nah: Array<[number, number]> = [
      [11.35, 46.497],
      [11.351, 46.497],
    ];
    const pose: CameraPose = { center: [11.35, 46.5], zoom: 12 };
    const leg = decisionForPoints(pose, nah, box, insets, { zoomCap: LEG_MAX_ZOOM });
    const route = decisionForPoints(pose, nah, box, insets, { zoomCap: ROUTE_MAX_ZOOM });
    expect(zoomOf(leg)).toBe(LEG_MAX_ZOOM);
    expect(zoomOf(route)).toBe(ROUTE_MAX_ZOOM);
  });

  test("noZoom: nach einem Layoutwechsel nur verschieben, gleiche Stufe", () => {
    const bounds = boundsOf(stadt)!;
    const pose: CameraPose = {
      center: centerForBounds(bounds, box, insets, 14),
      zoom: 14,
    };
    const move = decisionForPoints(pose, stadt, box, { ...NO_INSETS, bottom: 350 }, {
      zoomCap: ROUTE_MAX_ZOOM,
      noZoom: true,
    });
    expect(move.kind).toBe("ease");
    expect(zoomOf(move)).toBe(14);
  });

  test("ohne Punkte keine Bewegung", () => {
    const pose: CameraPose = { center: [11.35, 46.5], zoom: 12 };
    expect(decisionForPoints(pose, [], box, insets)).toEqual({ kind: "none" });
  });
});

describe("routeFitBox (Rand beim Einpassen)", () => {
  test("laesst an allen vier Seiten ROUTE_MARGIN frei", () => {
    const pad = fitPadding(box, insets);
    const free = routeFitBox(box, insets);
    // Der Rand kommt ZUSAETZLICH zu den verdeckten Flaechen (Suchspalte etc.).
    expect(free.width).toBe(box.width - pad.topLeft[0] - pad.bottomRight[0] - 2 * ROUTE_MARGIN);
    expect(free.height).toBe(box.height - pad.topLeft[1] - pad.bottomRight[1] - 2 * ROUTE_MARGIN);
  });

  test("Rand ist positiv — sonst klebt die Route am Bildrand", () => {
    expect(ROUTE_MARGIN).toBeGreaterThan(0);
  });
});

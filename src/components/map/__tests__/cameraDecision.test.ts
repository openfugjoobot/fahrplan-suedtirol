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
import { boundsOf, projectPixel, type CameraPose } from "../camera/geometry";
import { fitPadding, focusX, type Box, type Insets } from "../fitPadding";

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
    expect(pan.kind).toBe("fly");
    expect(zoomOf(pan)).toBe(16);
  });

  test("weiter Weg mit Zoomwechsel ist eine Fahrt (flyTo)", () => {
    const pose: CameraPose = { center: [11.0, 46.4], zoom: 10 };
    const move = decisionForPoint(pose, point, box, insets, { zoom: 15 });
    expect(move.kind).toBe("fly");
    expect(zoomOf(move)).toBe(15);
  });

  test("kleine Verschiebung mit kleiner Zoomkorrektur ist dieselbe Fahrt", () => {
    /*
      Es gibt keine zweite, „sanftere" Bewegung mehr: jede Kamera-Aenderung ist
      eine Fahrt mit MapLibres Vorgaben (wie der Standort-Knopf). Wie lange sie
      dauert, rechnet MapLibre aus Strecke und Zoomunterschied.
    */
    const pose: CameraPose = {
      center: centerForPoint(point.lon, point.lat, box, insets, 14),
      zoom: 14,
    };
    const move = decisionForPoint(pose, point, box, insets, { zoom: 14.4 });
    expect(move.kind).toBe("fly");
    expect(zoomOf(move)).toBeCloseTo(14.4, 2);
  });

  test("reine Verschiebung ohne Zoom: Fahrt mit gleicher Stufe", () => {
    const pose: CameraPose = { center: [11.35, 46.49], zoom: 13 };
    const move = decisionForPoint(pose, point, box, insets, { zoom: null });
    expect(move.kind).toBe("fly");
    expect(zoomOf(move)).toBe(13);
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
    expect(move.kind).toBe("fly");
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
    expect(move.kind).toBe("fly");
    expect(zoomOf(move)).toBe(14);
  });

  test("ohne Punkte keine Bewegung", () => {
    const pose: CameraPose = { center: [11.35, 46.5], zoom: 12 };
    expect(decisionForPoints(pose, [], box, insets)).toEqual({ kind: "none" });
  });
});

describe("gedrehte Karte (Kurs)", () => {
  /*
    Zwei-Finger-Drehen verschiebt den Versatz zwischen Kartenmitte und
    sichtbarem Feld um den Kurs: „rechts" liegt dann nicht mehr im Osten. Ohne
    die Drehung wandert der eigene Punkt beim Drehen aus der Mitte (gemeldet
    26.12.).
  */
  const punkt = { lon: 11.358386, lat: 46.496637 };
  const schirm: Box = { width: 1440, height: 900 };
  const spalte: Insets = { left: 444, top: 0, bottom: 0 };

  test("Fokus setzt den Punkt bei jedem Kurs ins sichtbare Feld", () => {
    for (const bearing of [0, 30, 90, 180, -45]) {
      const zoom = 15;
      const center = centerForPoint(punkt.lon, punkt.lat, schirm, spalte, zoom, bearing);
      const screen = projectPixel(punkt.lon, punkt.lat, { center, zoom, bearing }, schirm);
      const pad = fitPadding(schirm, spalte);
      expect(screen.x).toBeCloseTo(focusX(schirm, spalte.left ?? 0), 5);
      expect(screen.y).toBeCloseTo(pad.centerY, 5);
    }
  });

  test("Streckenmitte sitzt auch gedreht im sichtbaren Streifen", () => {
    const strecke: Array<[number, number]> = [
      [11.159, 46.671],
      [11.3584, 46.4966],
    ];
    const bounds = boundsOf(strecke)!;
    const bearing = 60;
    const zoom = 12;
    const center = centerForBounds(bounds, schirm, spalte, zoom, bearing);
    const mitte = [
      (bounds.east + bounds.west) / 2,
      (bounds.north + bounds.south) / 2,
    ] as [number, number];
    const screen = projectPixel(mitte[0], mitte[1], { center, zoom, bearing }, schirm);
    const pad = fitPadding(schirm, spalte);
    const erwartetX = (pad.topLeft[0] + (schirm.width - pad.bottomRight[0])) / 2;
    expect(screen.x).toBeCloseTo(erwartetX, 0);
    expect(screen.y).toBeCloseTo(pad.centerY, 0);
  });

  test("projectPixel dreht den Versatz: bei 90 Grad liegt Osten oben", () => {
    const pose: CameraPose = { center: [11, 46], zoom: 12, bearing: 90 };
    const osten = projectPixel(11.05, 46, pose, box);
    expect(osten.x).toBeCloseTo(box.width / 2, 6);
    expect(osten.y).toBeLessThan(box.height / 2);
  });

  test("Punkt mittig auf gedrehter Karte: keine Bewegung", () => {
    const bearing = 40;
    const zoom = 14;
    const pose: CameraPose = {
      center: centerForPoint(punkt.lon, punkt.lat, box, NO_INSETS, zoom, bearing),
      zoom,
      bearing,
    };
    expect(decisionForPoint(pose, punkt, box, NO_INSETS, { zoom })).toEqual({ kind: "none" });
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

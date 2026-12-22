import { fitPadding, focusX, type Box, type Insets } from "../fitPadding";
import {
  boundsOf,
  centerOf,
  mercLat,
  mercY,
  pixelDistance,
  projectPixel,
  zoomForBox,
  WORLD_PX_Z0,
  type CameraPose,
  type LngLatBox,
} from "./geometry";

/**
 * Kamera-Entscheidungen — rein, ohne MapLibre-Objekt.
 *
 * Warum es das gibt: fuenf Stellen bewegten die Kamera unabhaengig (Fokus,
 * Nachziehen nach Layout, Route, Fahrspur, Fahrzeug). Jede hatte ihre eigene
 * Dauer, und zwei liefen gleichzeitig — der spaetere gewann. Das sah aus wie
 * mehrere Stufen fuer einen Tipp. Jetzt entscheidet EINE Funktion, ob die
 * Kamera ueberhaupt faehrt, und der Controller fuehrt genau eine Bewegung aus.
 */

/**
 * Rand zwischen Route und Kartenrand beim Einpassen (px) — an allen vier
 * Seiten.
 *
 * Ohne ihn klebte die eingepasste Route am Bildrand (gemeldet: „bis ganz auf
 * den Bildschirmrand"). Der Rand kommt ZUSAETZLICH zu den verdeckten Flaechen
 * (Suchspalte, Maske, Blatt) aus `fitPadding`; die Route wird damit nicht nur
 * freigehalten, sondern bekommt auch Luft zu den Kanten.
 */
export const ROUTE_MARGIN = 24;

/** Toleranz, innerhalb derer ein Ziel als „schon in der Mitte" gilt (px). */
const CENTER_TOLERANCE_PX = 24;
/** Fuer einen einzelnen Punkt reicht eine engere Toleranz (Popup sitzt an ihm). */
const POINT_CENTER_TOLERANCE_PX = 12;
/** Unterhalb dieser Bewegung/ Zoomdifferenz ist eine Fahrt ein sanftes Gleiten. */
const NUDGE_VIEWPORT_SHARE = 0.6;
const NUDGE_MAX_ZOOM_DELTA = 1;
/** Kleinere Zoomunterschiede loesen keine eigene Bewegung aus. */
const ZOOM_TOLERANCE = 0.35;

const MIN_STRIP_HEIGHT = 120;
const MIN_FREE = 40;

/** Staerkster Zoom fuer eine ganze Route — darueber verliert sie den Rahmen. */
export const ROUTE_MAX_ZOOM = 13;
/** Staerkster Zoom fuer eine einzelne Etappe. */
export const LEG_MAX_ZOOM = 16;

export type CameraMove =
  | { kind: "none" }
  | {
      kind: "ease";
      center: [number, number];
      zoom: number;
      duration: number;
    }
  | {
      kind: "fly";
      center: [number, number];
      zoom: number;
    };

export interface MoveOptions {
  /** Systemeinstellung „Bewegung reduzieren": Position springt, keine Fahrt. */
  reduced?: boolean;
}

/** Kräftige ease-in-out-Kurve fuer Kamerabewegungen (≈ cubic-bezier(.77, 0, .175, 1)). */
export const cameraEasing = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export interface ViewRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
  centerX: number;
  centerY: number;
}

/** Sichtbarer Kartenstreifen (rechts der Suchspalte, zwischen Maske und Blatt). */
export function visibleRect(box: Box, insets: Insets): ViewRect {
  const padding = fitPadding(box, insets);
  const left = padding.topLeft[0];
  const right = box.width - padding.bottomRight[0];
  return {
    left,
    right,
    top: padding.strip.top,
    bottom: padding.strip.bottom,
    centerX: (left + right) / 2,
    centerY: padding.centerY,
  };
}

/**
 * Freies Rechteck fuer das Einpassen — der sichtbare Bereich minus
 * `ROUTE_MARGIN` an allen vier Seiten. Exportiert, damit die Rand-Regel ohne
 * WebGL geprueft werden kann.
 */
export function routeFitBox(box: Box, insets: Insets): Box {
  const padding = fitPadding(box, insets);
  const left = padding.topLeft[0] + ROUTE_MARGIN;
  const top = padding.topLeft[1] + ROUTE_MARGIN;
  const right = padding.bottomRight[0] + ROUTE_MARGIN;
  const bottom = padding.bottomRight[1] + ROUTE_MARGIN;
  const stripHeight = Math.max(MIN_STRIP_HEIGHT, padding.strip.bottom - padding.strip.top);
  return {
    width: Math.max(MIN_FREE, box.width - left - right),
    height: Math.max(MIN_FREE, Math.min(box.height - top - bottom, stripHeight)),
  };
}

/** Kartenmittelpunkt, bei dem `bounds` mittig im sichtbaren Streifen liegt. */
export function centerForBounds(
  bounds: LngLatBox,
  box: Box,
  insets: Insets,
  zoom: number,
): [number, number] {
  const padding = fitPadding(box, insets);
  const left = padding.topLeft[0];
  const right = padding.bottomRight[0];
  const [lng, lat] = centerOf(bounds);
  const offsetX = (right - left) / 2;
  const offsetY = padding.centerY - box.height / 2;
  const worldPx = WORLD_PX_Z0 * Math.pow(2, zoom);
  const centerLng = lng + (offsetX * 360) / worldPx;
  const centerLat = mercLat(mercY(lat) - offsetY / worldPx);
  return [centerLng, centerLat];
}

/** Kartenmittelpunkt, bei dem ein einzelner Punkt mittig im sichtbaren Streifen liegt. */
export function centerForPoint(
  lon: number,
  lat: number,
  box: Box,
  insets: Insets,
  zoom: number,
): [number, number] {
  const padding = fitPadding(box, insets);
  const targetX = focusX(box, insets.left ?? 0);
  const targetY = padding.centerY;
  const worldPx = WORLD_PX_Z0 * Math.pow(2, zoom);
  const dx = targetX - box.width / 2;
  const dy = targetY - box.height / 2;
  return [
    lon - (dx * 360) / worldPx,
    mercLat(mercY(lat) - dy / worldPx),
  ];
}

/** Liegen alle Punkte im sichtbaren Streifen (mit `margin` px Abstand)? */
export function pointsAllVisible(
  points: ReadonlyArray<readonly [number, number]>,
  pose: CameraPose,
  box: Box,
  insets: Insets,
  margin: number = 0,
): boolean {
  const rect = visibleRect(box, insets);
  for (const [lng, lat] of points) {
    const p = projectPixel(lng, lat, pose, box);
    if (
      p.x < rect.left + margin ||
      p.x > rect.right - margin ||
      p.y < rect.top + margin ||
      p.y > rect.bottom - margin
    ) {
      return false;
    }
  }
  return true;
}

export function pointVisible(
  lon: number,
  lat: number,
  pose: CameraPose,
  box: Box,
  insets: Insets,
  margin: number = 0,
): boolean {
  return pointsAllVisible([[lon, lat]], pose, box, insets, margin);
}

function chooseMove(
  current: CameraPose,
  target: CameraPose,
  box: Box,
  options: MoveOptions = {},
): CameraMove {
  const zoomDelta = target.zoom - current.zoom;
  const shiftPx = pixelDistance(current.center, target.center, current.zoom);
  const minDim = Math.max(1, Math.min(box.width, box.height));
  const frac = Math.min(1, Math.max(0, shiftPx / (NUDGE_VIEWPORT_SHARE * minDim)));

  if (options.reduced) {
    if (Math.abs(zoomDelta) < 0.05 && shiftPx <= CENTER_TOLERANCE_PX) return { kind: "none" };
    return { kind: "ease", center: target.center, zoom: target.zoom, duration: 0 };
  }

  if (Math.abs(zoomDelta) < 0.05) {
    if (shiftPx <= CENTER_TOLERANCE_PX) return { kind: "none" };
    // Nur verschieben: ruhig gleiten, ohne Zoom-Bogen.
    return {
      kind: "ease",
      center: target.center,
      zoom: target.zoom,
      duration: Math.round(240 + 360 * frac),
    };
  }

  const small =
    shiftPx < NUDGE_VIEWPORT_SHARE * minDim &&
    Math.abs(zoomDelta) < NUDGE_MAX_ZOOM_DELTA;
  if (small) {
    return {
      kind: "ease",
      center: target.center,
      zoom: target.zoom,
      duration: Math.round(280 + 60 * frac),
    };
  }

  return { kind: "fly", center: target.center, zoom: target.zoom };
}

export interface PointDecisionOptions extends MoveOptions {
  /** Gewuenschte Zoomstufe; `null`/fehlend = aktuelle Stufe behalten. */
  zoom?: number | null;
  /** Nur verschieben, niemals zoomen (Nachziehen nach Layoutwechsel). */
  noZoom?: boolean;
  minZoom?: number;
  maxZoomLimit?: number;
}

/**
 * Fokus auf einen Punkt (Haltestelle, Fahrzeug, Kartencluster).
 *
 * Nie grundlos herauszoomen: wer schon naeher dran ist als der gewuenschte
 * Fokus-Zoom, bleibt dort und verschiebt nur.
 */
export function decisionForPoint(
  current: CameraPose,
  point: { lon: number; lat: number },
  box: Box,
  insets: Insets,
  options: PointDecisionOptions = {},
): CameraMove {
  const minZoom = options.minZoom ?? 0;
  const maxZoomLimit = options.maxZoomLimit ?? 22;
  const requested = options.noZoom ? null : options.zoom;

  let targetZoom = current.zoom;
  if (typeof requested === "number" && requested > 0) {
    targetZoom =
      current.zoom >= requested
        ? Math.min(current.zoom, maxZoomLimit)
        : Math.min(requested, maxZoomLimit);
    targetZoom = Math.max(targetZoom, minZoom);
  }

  const center = centerForPoint(point.lon, point.lat, box, insets, targetZoom);
  const padding = fitPadding(box, insets);
  const targetX = focusX(box, insets.left ?? 0);
  const targetY = padding.centerY;
  const screen = projectPixel(point.lon, point.lat, current, box);
  const distance = Math.hypot(screen.x - targetX, screen.y - targetY);

  if (Math.abs(targetZoom - current.zoom) < 0.05 && distance <= POINT_CENTER_TOLERANCE_PX) {
    return { kind: "none" };
  }
  return chooseMove(
    current,
    { center, zoom: targetZoom },
    box,
    { reduced: options.reduced },
  );
}

export interface PointsDecisionOptions extends MoveOptions {
  /** Deckel fuer das Hineinzoomen (ganze Route 13, Etappe 16). */
  zoomCap?: number;
  /** Nur verschieben, niemals zoomen. */
  noZoom?: boolean;
  minZoom?: number;
  maxZoomLimit?: number;
}

/**
 * Verbindung, Etappe oder Fahrspur einpassen.
 *
 * Regeln:
 * - Passt die Strecke bei aktuellem Zoom und ist die Zoomstufe nicht deutlich
 *   von der Zielstufe entfernt, bleibt der Zoom; nur die Mitte wandert nach.
 * - Herausgezoomt wird NUR, wenn die Strecke sonst nicht passt — gerade genug.
 * - Hineingezoomt wird hoechstens bis zum Deckel (`zoomCap`).
 */
export function decisionForPoints(
  current: CameraPose,
  points: ReadonlyArray<readonly [number, number]>,
  box: Box,
  insets: Insets,
  options: PointsDecisionOptions = {},
): CameraMove {
  if (points.length === 0) return { kind: "none" };
  const einziger = points[0];
  if (points.length === 1 && einziger) {
    return decisionForPoint(
      current,
      { lon: einziger[0], lat: einziger[1] },
      box,
      insets,
      {
        ...options,
        zoom: options.noZoom ? null : options.zoomCap ?? ROUTE_MAX_ZOOM,
      },
    );
  }

  const bounds = boundsOf(points);
  if (!bounds) return { kind: "none" };

  const minZoom = options.minZoom ?? 0;
  const maxZoomLimit = options.maxZoomLimit ?? 22;
  const zoomCap = Math.min(options.zoomCap ?? ROUTE_MAX_ZOOM, maxZoomLimit);
  const zFit = zoomForBox(bounds, routeFitBox(box, insets), maxZoomLimit, minZoom);
  const desiredZoom = Math.min(zFit, zoomCap);

  let targetZoom: number;
  if (options.noZoom) {
    targetZoom = current.zoom;
  } else if (current.zoom > zFit + 0.05) {
    // Strecke ist zu gross fuer den Ausschnitt: gerade genug herauszoomen.
    targetZoom = zFit;
  } else if (current.zoom < desiredZoom - 0.05) {
    targetZoom = desiredZoom;
  } else {
    targetZoom = current.zoom;
  }

  /*
    Kleine Zoomabweichung, waehrend die Strecke schon sichtbar ist: nicht
    wegen ein paar Zehntel fahren. Sonst springt die Karte bei jedem
    Sheet-Settling um eine halbe Stufe.
  */
  if (
    Math.abs(targetZoom - current.zoom) <= ZOOM_TOLERANCE &&
    Math.abs(targetZoom - current.zoom) > 0.05 &&
    pointsAllVisible(points, current, box, insets, 0)
  ) {
    targetZoom = current.zoom;
  }

  const center = centerForBounds(bounds, box, insets, targetZoom);

  if (Math.abs(targetZoom - current.zoom) < 0.05) {
    /*
      Zielmittelpunkt gegen die aktuelle Kartenmitte: `center` ist bereits so
      gewaehlt, dass die Strecke im sichtbaren Streifen mittig sitzt. Steht die
      Kamera schon dort (oder fast), gibt es nichts zu tun.
    */
    const screen = projectPixel(center[0], center[1], current, box);
    const dx = screen.x - box.width / 2;
    const dy = screen.y - box.height / 2;
    if (Math.abs(dx) <= CENTER_TOLERANCE_PX && Math.abs(dy) <= CENTER_TOLERANCE_PX) {
      return { kind: "none" };
    }
  }

  return chooseMove(
    current,
    { center, zoom: targetZoom },
    box,
    { reduced: options.reduced },
  );
}

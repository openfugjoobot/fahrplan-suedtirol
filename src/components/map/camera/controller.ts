import type * as ml from "maplibre-gl";
import type { Box, Insets } from "../fitPadding";
import { applyCameraMove } from "./apply";
import {
  ROUTE_MAX_ZOOM,
  decisionForPoint,
  decisionForPoints,
  pointVisible,
  pointsAllVisible,
  type CameraMove,
} from "./decision";
import type { CameraPose } from "./geometry";

/**
 * Ein Kamera-Controller pro Karte.
 *
 * Alle Aufrufer (Fokus, Route, Fahrspur, Fahrzeug, Klick) liefern nur noch
 * eine Absicht. Der Controller:
 *  - wartet, bis die Layout-Raender (Sheet, Suchmaske) 120 ms stabil sind
 *    (hoechstens 300 ms), damit die Landung mit den ENDGUELTIGEN Raendern
 *    gerechnet wird — kein Nachflug nach 380/600 ms mehr;
 *  - fuehrt pro Absicht genau EINE Bewegung aus (`easeTo` oder `flyTo`);
 *  - laesst hoehere Prioritaeten gewinnen (Fahrzeug > Fokus > Route > Fahrspur)
 *    und bricht eine laufende Bewegung ab, wenn eine neue Absicht kommt;
 *  - zieht nur noch nach, wenn ein Ziel durch einen Layoutwechsel wirklich
 *    aus dem sichtbaren Streifen faellt — und dann ohne Zoom.
 */

export type CameraSource = "vehicle" | "focus" | "route" | "tripRun";

export type CameraIntent =
  | {
      source: CameraSource;
      kind: "point";
      lon: number;
      lat: number;
      /** Gewuenschte Zoomstufe; `null` = aktuelle behalten. */
      zoom?: number | null;
    }
  | {
      source: CameraSource;
      kind: "points";
      points: Array<[number, number]>;
      /** Deckel fuer das Hineinzoomen. */
      zoomCap?: number;
    };

const PRIORITY: Record<CameraSource, number> = {
  vehicle: 3,
  focus: 2,
  route: 1,
  tripRun: 0,
};

/** So lange muessen die Raender unveraendert sein, bevor geflogen wird. */
export const SETTLE_MS = 120;
/** Laenger darf eine Absicht nie warten, auch wenn das Layout noch pulsiert. */
export const SETTLE_MAX_MS = 300;
/** Nach einem Layoutwechsel: so lange Ruhe, bevor nachgezogen wird. */
export const RECHECK_DEBOUNCE_MS = 140;

const INSET_EPSILON = 2;

export interface CameraControllerOptions {
  map: ml.Map;
  getInsets: () => Insets;
  reducedMotion?: () => boolean;
  now?: () => number;
}

function boxOfMap(map: ml.Map): Box {
  const canvas = map.getCanvas();
  return { width: canvas.clientWidth, height: canvas.clientHeight };
}

function poseOfMap(map: ml.Map): CameraPose | null {
  const center = map.getCenter?.();
  if (!center) return null;
  return { center: [center.lng, center.lat], zoom: map.getZoom() };
}

function cloneInsets(insets: Insets): Insets {
  return { left: insets.left, top: insets.top, bottom: insets.bottom };
}

function insetsChanged(a: Insets, b: Insets): boolean {
  const differs = (x: number | undefined, y: number | undefined) =>
    Math.abs((y ?? 0) - (x ?? 0)) > INSET_EPSILON;
  return differs(a.left, b.left) || differs(a.top, b.top) || differs(a.bottom, b.bottom);
}

function systemReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export class CameraController {
  private readonly map: ml.Map;
  private readonly getInsets: () => Insets;
  private readonly reduced: () => boolean;
  private readonly now: () => number;

  private pending: CameraIntent | null = null;
  private active: CameraIntent | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private recheckTimer: ReturnType<typeof setTimeout> | null = null;
  private firstPendingAt: number | null = null;
  private lastInsets: Insets;
  private lastInsetsAt: number;
  private disposed = false;

  constructor(options: CameraControllerOptions) {
    this.map = options.map;
    this.getInsets = options.getInsets;
    this.reduced = options.reducedMotion ?? systemReducedMotion;
    this.now = options.now ?? Date.now;
    this.lastInsets = cloneInsets(this.getInsets());
    /*
      Startzeit der letzten Rand-Aenderung: beim Aufbau sind die Raender noch
      nicht gemessen, deshalb erst nach SETTLE_MS als stabil betrachten.
    */
    this.lastInsetsAt = this.now();
  }

  /** Neue Absicht melden. Gleiche Quelle ersetzt; hoehere Prioritaet gewinnt. */
  request(intent: CameraIntent): void {
    if (this.disposed) return;
    const priority = PRIORITY[intent.source];
    if (this.pending && PRIORITY[this.pending.source] > priority) return;
    if (this.active && PRIORITY[this.active.source] > priority && this.isMoving()) return;

    this.pending = intent;
    this.scheduleFlush();
  }

  /** Layout-Raender melden (MapView ruft das bei jedem Render mit neuen Werten). */
  setInsets(insets: Insets): void {
    if (this.disposed) return;
    if (!insetsChanged(this.lastInsets, insets)) return;
    this.lastInsets = cloneInsets(insets);
    this.lastInsetsAt = this.now();

    if (this.pending) {
      this.scheduleFlush();
      return;
    }
    if (this.active) {
      if (this.recheckTimer != null) clearTimeout(this.recheckTimer);
      this.recheckTimer = setTimeout(() => {
        this.recheckTimer = null;
        this.recheck();
      }, RECHECK_DEBOUNCE_MS);
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer != null) clearTimeout(this.timer);
    if (this.recheckTimer != null) clearTimeout(this.recheckTimer);
    this.timer = null;
    this.recheckTimer = null;
    this.pending = null;
    this.active = null;
  }

  private isMoving(): boolean {
    try {
      return typeof this.map.isMoving === "function" ? this.map.isMoving() : false;
    } catch {
      return false;
    }
  }

  private scheduleFlush(): void {
    if (this.timer != null) clearTimeout(this.timer);
    const now = this.now();
    if (this.firstPendingAt == null) this.firstPendingAt = now;
    const stableFor = now - this.lastInsetsAt;
    const settleWait = Math.max(0, SETTLE_MS - stableFor);
    const maxWait = Math.max(0, SETTLE_MAX_MS - (now - this.firstPendingAt));
    const wait = Math.min(settleWait, maxWait);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, wait);
  }

  private decide(
    intent: CameraIntent,
    pose: CameraPose,
    box: Box,
    insets: Insets,
    noZoom: boolean,
  ): CameraMove {
    let minZoom = 0;
    let maxZoomLimit = 22;
    try {
      minZoom = typeof this.map.getMinZoom === "function" ? this.map.getMinZoom() : 0;
      maxZoomLimit = typeof this.map.getMaxZoom === "function" ? this.map.getMaxZoom() : 22;
    } catch {
      /* Testkarte ohne Zoom-Grenzen. */
    }
    const reduced = this.reduced();

    if (intent.kind === "point") {
      return decisionForPoint(
        pose,
        { lon: intent.lon, lat: intent.lat },
        box,
        insets,
        {
          zoom: intent.zoom ?? null,
          noZoom,
          reduced,
          minZoom,
          maxZoomLimit,
        },
      );
    }
    return decisionForPoints(pose, intent.points, box, insets, {
      zoomCap: intent.zoomCap ?? ROUTE_MAX_ZOOM,
      noZoom,
      reduced,
      minZoom,
      maxZoomLimit,
    });
  }

  private flush(): void {
    if (this.disposed || !this.pending) return;
    const intent = this.pending;
    this.pending = null;
    this.firstPendingAt = null;

    const pose = poseOfMap(this.map);
    if (!pose) return;
    const move = this.decide(intent, pose, boxOfMap(this.map), this.getInsets(), false);
    applyCameraMove(this.map, move);
    this.active = intent;
  }

  private recheck(): void {
    if (this.disposed || this.pending || !this.active) return;
    const pose = poseOfMap(this.map);
    if (!pose) return;
    const box = boxOfMap(this.map);
    const insets = this.getInsets();
    const intent = this.active;

    const visible =
      intent.kind === "point"
        ? pointVisible(intent.lon, intent.lat, pose, box, insets, 4)
        : pointsAllVisible(intent.points, pose, box, insets, 4);
    if (visible) return;

    const move = this.decide(intent, pose, box, insets, true);
    applyCameraMove(this.map, move);
  }
}

export function createCameraController(
  map: ml.Map,
  getInsets: () => Insets,
  options: { reducedMotion?: () => boolean; now?: () => number } = {},
): CameraController {
  return new CameraController({ map, getInsets, ...options });
}

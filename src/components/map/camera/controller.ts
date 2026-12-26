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
 * Alle Aufrufer (Fokus, Route, Fahrspur, Fahrzeug, Klick) liefern nur noch
 * eine Absicht. Der Controller:
 *  - fasst Absichten desselben Ticks zusammen und fuehrt sie im naechsten Tick
 *    aus — ohne eigene Wartezeit, damit eine Fahrt sofort beginnt wie beim
 *    Standort-Knopf;
 *  - fuehrt pro Absicht genau EINE Bewegung aus (`flyTo`, siehe `apply.ts`);
 *  - laesst hoehere Prioritaeten gewinnen (Fahrzeug > Fokus > Route > Fahrspur);
 *  - zieht nur noch nach, wenn ein Ziel durch einen Layoutwechsel wirklich
 *    aus dem sichtbaren Streifen faellt — und erst, wenn die laufende Fahrt
 *    steht (sonst wuerde die Nachzieh-Regel eine Zwischenstufe festschreiben).
 *  - **zoomt beim Nachziehen nie.** Ein aufgehendes Blatt verschiebt die Karte
 *    hoechstens, es aendert nicht ihren Massstab (gemeldet 25.12.: „Wenn ein
 *    Sheet voll ist, soll die Karte im Hintergrund nicht erneut zoomen").
 * Frueher wartete der Controller 120–300 ms auf stabile Layout-Raender, damit
 * mit dem ENDSTAND gerechnet wurde. Das kostete bei jedem Tipp eine sichtbare
 * Pause. Jetzt beginnt die Fahrt sofort mit den bekannten Raendern; aendern
 * sie sich kurz danach (Blatt klappt auf), folgt daraus die normale
 * Nachzieh-Regel unten.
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

/** Nach einem Layoutwechsel: so lange Ruhe, bevor nachgezogen wird. */
export const RECHECK_DEBOUNCE_MS = 140;

const INSET_EPSILON = 2;

export interface CameraControllerOptions {
  map: ml.Map;
  getInsets: () => Insets;
}

function boxOfMap(map: ml.Map): Box {
  const canvas = map.getCanvas();
  return { width: canvas.clientWidth, height: canvas.clientHeight };
}

function poseOfMap(map: ml.Map): CameraPose | null {
  const center = map.getCenter?.();
  if (!center) return null;
  /*
    Der Kurs gehoert zum Stand: Auf einer gedrehten Karte liegt „rechts" nicht
    mehr im Osten, und ohne ihn rechnet jeder Fokus am sichtbaren Ziel vorbei.
  */
  const bearing = typeof map.getBearing === "function" ? map.getBearing() : 0;
  return { center: [center.lng, center.lat], zoom: map.getZoom(), bearing };
}

function cloneInsets(insets: Insets): Insets {
  return { left: insets.left, top: insets.top, bottom: insets.bottom };
}

function insetsChanged(a: Insets, b: Insets): boolean {
  const differs = (x: number | undefined, y: number | undefined) =>
    Math.abs((y ?? 0) - (x ?? 0)) > INSET_EPSILON;
  return differs(a.left, b.left) || differs(a.top, b.top) || differs(a.bottom, b.bottom);
}

export class CameraController {
  private readonly map: ml.Map;
  private readonly getInsets: () => Insets;

  private pending: CameraIntent | null = null;
  private active: CameraIntent | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private recheckTimer: ReturnType<typeof setTimeout> | null = null;
  private lastInsets: Insets;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(options: CameraControllerOptions) {
    this.map = options.map;
    this.getInsets = options.getInsets;
    this.lastInsets = cloneInsets(this.getInsets());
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

    /*
      Eine ausstehende Absicht rechnet beim Ausfuehren ohnehin mit den dann
      gueltigen Raendern (`getInsets`). Nur eine schon gelaufene Fahrt muss
      pruefen, ob ihr Ziel noch sichtbar ist.
    */
    if (this.pending) return;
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
    if (this.idleTimer != null) clearTimeout(this.idleTimer);
    this.timer = null;
    this.recheckTimer = null;
    this.idleTimer = null;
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

  /**
   * Naechster Tick statt sofort: so bleiben mehrere Absichten desselben Renders
   * eine einzige Fahrt (Prioritaet entscheidet), ohne dass jemand auf ein
   * „stabiles Layout" wartet.
   */
  private scheduleFlush(): void {
    if (this.timer != null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, 0);
  }

  private decide(
    intent: CameraIntent,
    pose: CameraPose,
    box: Box,
    insets: Insets,
    noZoom = false,
  ): CameraMove {
    let minZoom = 0;
    let maxZoomLimit = 22;
    try {
      minZoom = typeof this.map.getMinZoom === "function" ? this.map.getMinZoom() : 0;
      maxZoomLimit = typeof this.map.getMaxZoom === "function" ? this.map.getMaxZoom() : 22;
    } catch {
      /* Testkarte ohne Zoom-Grenzen. */
    }

    if (intent.kind === "point") {
      return decisionForPoint(
        pose,
        { lon: intent.lon, lat: intent.lat },
        box,
        insets,
        {
          zoom: intent.zoom ?? null,
          noZoom,
          minZoom,
          maxZoomLimit,
        },
      );
    }
    return decisionForPoints(pose, intent.points, box, insets, {
      zoomCap: intent.zoomCap ?? ROUTE_MAX_ZOOM,
      noZoom,
      minZoom,
      maxZoomLimit,
    });
  }

  private flush(): void {
    if (this.disposed || !this.pending) return;
    const intent = this.pending;
    this.pending = null;

    const pose = poseOfMap(this.map);
    if (!pose) return;
    const move = this.decide(intent, pose, boxOfMap(this.map), this.getInsets());
    applyCameraMove(this.map, move);
    this.active = intent;
  }

  /** Fahrt laeuft: so lange warten, bis sie steht (kurzer Takt, kein Timer-Rennen). */
  private recheckWhenIdle(): void {
    if (this.idleTimer != null || this.disposed) return;
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      this.recheck();
    }, 120);
  }

  private recheck(): void {
    if (this.disposed || this.pending || !this.active) return;
    /*
      Nicht in eine laufende Fahrt hinein entscheiden: `poseOfMap` liefert
      dann eine ZWISCHENSTELLUNG (bei einer Fahrt mit Zoomunterschied sogar
      eine Stufe weiter heraus als Start und Ziel). „Nur verschieben" haette
      diese Zwischenstufe festgeschrieben — genau so sprang die Karte beim
      Einpassen „irgendwohin".
    */
    if (this.isMoving()) {
      this.recheckWhenIdle();
      return;
    }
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

    /*
      Volle Entscheidung, aber ohne Zoom: ist das Ziel durch den neuen Rand
      nicht mehr ganz zu sehen, wandert die Mitte gerade so weit nach, wie es
      passt — der Massstab bleibt. Frueher rechnete dieser Zweig den Fit neu
      und zoomte heraus; auf dem Telefon sah man die Karte hinter dem Blatt
      deshalb bei jedem Aufziehen eine Stufe springen.
    */
    const move = this.decide(intent, pose, box, insets, true);
    applyCameraMove(this.map, move);
  }
}

export function createCameraController(
  map: ml.Map,
  getInsets: () => Insets,
): CameraController {
  return new CameraController({ map, getInsets });
}

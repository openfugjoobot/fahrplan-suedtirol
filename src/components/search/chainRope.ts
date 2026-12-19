/**
 * Physik des haengenden Verbindungsfadens in der Schnellwahl.
 *
 * Der Faden ist ein echtes Seil aus mehreren Massenpunkten (Verlet-Integration
 * mit Abstands-Nebenbedingungen), an Start- und Zielkreis festgenagelt. Die
 * Schwerkraft zieht ihn nach unten, die Laenge ist laenger als der direkte Weg
 * (dadurch haengt er durch), und der Bewegungssensor des Telefons schiebt bzw.
 * schuettelt die Massenpunkte. Alles hier ist reine Mathematik ohne DOM —
 * dadurch sind die Faelle (Hang, Schwingung, Sensor, Ausklingen) testbar.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface RopeState {
  /** Massenpunkte von Start (0) bis Ziel (letzter); die Enden sind fest. */
  points: Vec2[];
  /** Vorige Positionen fuer die Verlet-Integration (Geschwindigkeit). */
  previous: Vec2[];
  pinA: Vec2;
  pinB: Vec2;
  segmentLength: number;
  totalLength: number;
}

/** Eingaben des Bewegungssensors (alle optional, fehlende Werte = 0). */
export interface RopeSensor {
  /** DeviceOrientation: Neigung links/rechts in Grad. */
  gamma?: number | null;
  /** DeviceOrientation: Neigung vor/zurueck in Grad (aufrecht ≈ 90). */
  beta?: number | null;
  /** DeviceMotion rotationRate: Drehung um die Achsen in Grad/s. */
  rotationGamma?: number | null;
  rotationBeta?: number | null;
  /** DeviceMotion lineare Beschleunigung in m/s² (ohne Schwerkraft). */
  accelX?: number | null;
  accelY?: number | null;
}

/** Anzahl der Seilsegmente — genug fuer eine weiche Kurve, wenig genug fuer rAF. */
export const ROPE_SEGMENTS = 16;
/**
 * Der Faden ist 18 % laenger als die direkte Verbindung. Vorher war er eine
 * flache Quadratur mit 9 % Durchhang; jetzt haengt er sichtbar laenger durch
 * (Wunsch 19.12.).
 */
export const ROPE_SLACK = 0.18;
/** Schwerkraft in px/s² (Buehne ist einige hundert Pixel gross). */
export const ROPE_GRAVITY = 1500;
/** Daempfung pro Sekunde (exp): laesst die Schwingung sichtbar ausklingen. */
export const ROPE_DAMPING = 0.9;
const ROPE_ITERATIONS = 9;
const MAX_SUBSTEP = 1 / 120;
const MAX_FRAME_DT = 0.05;
/** Sehr empfindlich: schon wenige Grad Neigung geben eine starke Kraft. */
export const ROPE_TILT_GAIN = 10;
const ROPE_SHAKE_GAIN = 1.8;
const ROPE_LINEAR_GAIN = 150;
export const ROPE_MAX_ACCELERATION = 16000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finite(value: number | null | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

/**
 * Seil anlegen. Die Endpunkte sind in Buehnen-Pixeln. `initialVelocity` ist
 * die Wurfrichtung beim Loslassen (px/s) und laesst den Faden nach dem
 * Erscheinen noch nachschwingen; ohne sie faellt er aus der flacheren
 * Startform in seinen Durchhang.
 */
export function createRope(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  options: {
    segments?: number;
    slack?: number;
    initialVelocity?: Vec2 | null;
    /** Start-Durchhang als Anteil des Gleichgewichts (0 = gerade). */
    initialSag?: number;
  } = {},
): RopeState {
  const segments = Math.max(2, Math.floor(options.segments ?? ROPE_SEGMENTS));
  const slack = Math.max(0, options.slack ?? ROPE_SLACK);
  const chord = Math.hypot(bx - ax, by - ay) || 1;
  const totalLength = chord * (1 + slack);
  const segmentLength = totalLength / segments;
  /*
    Naeherung fuer eine Parabel: Laenge ≈ chord * (1 + 8/3 * (sag/chord)^2).
    Daraus folgt der Durchhang, der zu der gewaehlten Mehrlaenge gehoert.
  */
  const equilibriumSag = chord * Math.sqrt((slack * 3) / 8);
  const sag = Math.max(0, (options.initialSag ?? 0.35) * equilibriumSag);
  const velocity = options.initialVelocity ?? { x: 0, y: 0 };
  const refStep = 1 / 120;
  const points: Vec2[] = [];
  const previous: Vec2[] = [];
  for (let index = 0; index <= segments; index += 1) {
    const t = index / segments;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t + sag * 4 * t * (1 - t);
    points.push({ x, y });
    // Enden sind fest; die Wurfgeschwindigkeit wirkt am staerksten in der Mitte.
    const scale = Math.sin(Math.PI * t);
    previous.push({
      x: x - clamp(velocity.x, -2400, 2400) * refStep * scale,
      y: y - clamp(velocity.y, -2400, 2400) * refStep * scale,
    });
  }
  return {
    points,
    previous,
    pinA: { x: ax, y: ay },
    pinB: { x: bx, y: by },
    segmentLength,
    totalLength,
  };
}

function stepOnce(rope: RopeState, dt: number, acceleration: Vec2): void {
  const damping = Math.exp(-ROPE_DAMPING * dt);
  const last = rope.points.length - 1;
  for (let index = 1; index < last; index += 1) {
    const point = rope.points[index];
    const prev = rope.previous[index];
    const vx = (point.x - prev.x) * damping;
    const vy = (point.y - prev.y) * damping;
    prev.x = point.x;
    prev.y = point.y;
    point.x += vx + acceleration.x * dt * dt;
    point.y += vy + acceleration.y * dt * dt;
  }
  // Enden festnageln (sie werden von der Schwerkraft nicht bewegt).
  rope.points[0].x = rope.pinA.x;
  rope.points[0].y = rope.pinA.y;
  rope.previous[0].x = rope.pinA.x;
  rope.previous[0].y = rope.pinA.y;
  rope.points[last].x = rope.pinB.x;
  rope.points[last].y = rope.pinB.y;
  rope.previous[last].x = rope.pinB.x;
  rope.previous[last].y = rope.pinB.y;

  /*
    Abstands-Nebenbedingungen mehrfach entspannen: dazwischen verteilt sich
    die Korrektur auf beide Nachbarn, an den Enden nur auf den freien Punkt.
    So bleibt die Seillaenge erhalten und der Faden bildet einen Bogen.
  */
  for (let iteration = 0; iteration < ROPE_ITERATIONS; iteration += 1) {
    for (let index = 0; index < last; index += 1) {
      const a = rope.points[index];
      const b = rope.points[index + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 1e-6) continue;
      const correction = (distance - rope.segmentLength) / distance;
      const pinA = index === 0;
      const pinB = index === last - 1;
      if (pinA && !pinB) {
        b.x -= dx * correction;
        b.y -= dy * correction;
      } else if (pinB && !pinA) {
        a.x += dx * correction;
        a.y += dy * correction;
      } else if (!pinA && !pinB) {
        const half = correction * 0.5;
        a.x += dx * half;
        a.y += dy * half;
        b.x -= dx * half;
        b.y -= dy * half;
      }
    }
    rope.points[0].x = rope.pinA.x;
    rope.points[0].y = rope.pinA.y;
    rope.points[last].x = rope.pinB.x;
    rope.points[last].y = rope.pinB.y;
  }
}

/**
 * Einen Zeitschritt simulieren. Teilen in kleine Unterschritte, damit die
 * Verlet-Integration auch bei einem langen Frame stabil bleibt.
 */
export function stepRope(rope: RopeState, dtSeconds: number, acceleration: Vec2): void {
  const dt = clamp(dtSeconds, 0, MAX_FRAME_DT);
  if (dt <= 0) return;
  const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
  const h = dt / steps;
  for (let step = 0; step < steps; step += 1) {
    stepOnce(rope, h, acceleration);
  }
}

/**
 * Sensorwerte in eine Beschleunigung der Seilpunkte umrechnen (px/s²).
 *
 * Die Neigung wirkt sehr empfindlich: 5° kippen den Faden deutlich. Drehung
 * und lineare Beschleunigung (Schuetteln) kommen als zusaetzliche Stoesse
 * dazu; alles wird begrenzt, damit ein Ausreisser das Seil nicht zerreisst.
 */
export function ropeAcceleration(sensor?: RopeSensor | null): Vec2 {
  const gamma = clamp(finite(sensor?.gamma, 0), -60, 60);
  const beta = clamp(finite(sensor?.beta, 90), -60, 150);
  const tilt = Math.sin((gamma * Math.PI) / 180);
  const pitch = Math.sin(((beta - 90) * Math.PI) / 180);
  let x = -tilt * ROPE_GRAVITY * ROPE_TILT_GAIN;
  let y = ROPE_GRAVITY + pitch * ROPE_GRAVITY * 0.8;

  const rotationGamma = clamp(finite(sensor?.rotationGamma, 0), -360, 360);
  const rotationBeta = clamp(finite(sensor?.rotationBeta, 0), -360, 360);
  x += clamp(rotationGamma / 90, -1, 1) * ROPE_GRAVITY * ROPE_SHAKE_GAIN;
  y += clamp(rotationBeta / 90, -1, 1) * ROPE_GRAVITY * ROPE_SHAKE_GAIN;

  const accelX = clamp(finite(sensor?.accelX, 0), -20, 20);
  const accelY = clamp(finite(sensor?.accelY, 0), -20, 20);
  x += accelX * ROPE_LINEAR_GAIN;
  y += accelY * ROPE_LINEAR_GAIN;

  const magnitude = Math.hypot(x, y);
  if (magnitude > ROPE_MAX_ACCELERATION) {
    const scale = ROPE_MAX_ACCELERATION / magnitude;
    x *= scale;
    y *= scale;
  }
  return { x, y };
}

function format(value: number): string {
  return (Math.round(value * 1000) / 1000).toString();
}

/**
 * Seil als weicher SVG-Pfad in Prozent der Buehne (viewBox 0 0 100 100).
 * Die Enden liegen exakt auf den beiden Kreis-Mittelpunkten.
 */
export function ropePath(rope: RopeState, width: number, height: number): string {
  const w = width || 1;
  const h = height || 1;
  const toX = (x: number) => (x / w) * 100;
  const toY = (y: number) => (y / h) * 100;
  const points = rope.points;
  let d = `M ${format(toX(points[0].x))} ${format(toY(points[0].y))}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const control = points[index];
    const next = points[index + 1];
    const midX = (control.x + next.x) / 2;
    const midY = (control.y + next.y) / 2;
    d += ` Q ${format(toX(control.x))} ${format(toY(control.y))} ${format(toX(midX))} ${format(toY(midY))}`;
  }
  const end = points[points.length - 1];
  d += ` L ${format(toX(end.x))} ${format(toY(end.y))}`;
  return d;
}

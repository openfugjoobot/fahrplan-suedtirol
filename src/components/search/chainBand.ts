/**
 * Elastisches Band des Verbindungsfadens in der Schnellwahl.
 *
 * Das Band ist zwischen Start- und Zielkreis eingespannt. Beim Loslassen wird
 * es wie eine Gitarrensaite angerissen: eine stehende Welle (Grundmode)
 * schwingt quer zur Verbindungslinie und klingt langsam aus. Danach bleibt
 * exakt die gerade, gespannte Linie stehen. Alles hier ist reine Mathematik
 * ohne DOM — dadurch sind Schwingung und Ausklingen testbar.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface BandState {
  /** Endpunkte in Buehnen-Pixeln. */
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Einheitsnormale senkrecht zur Verbindungslinie. */
  nx: number;
  ny: number;
  /** Startauslenkung in px; das Vorzeichen gibt die Richtung an. */
  amplitude: number;
  /** Frequenz der Grundschwingung in Hz. */
  frequency: number;
  /** Zeitkonstante des Ausklingens in Sekunden. */
  decay: number;
  /** Verstrichene Zeit seit dem Anreissen in Sekunden. */
  elapsed: number;
}

export interface BandOptions {
  /** Startauslenkung in px (0 = sofort gerade). */
  amplitude?: number;
  frequency?: number;
  decay?: number;
}

/** Straff gespannte Grundschwingung: schnell und mit richtig Zug drauf. */
export const BAND_FREQUENCY_HZ = 2.8;
/** Klingt trotzdem weich und gut sichtbar aus (rund vier Sekunden). */
export const BAND_DECAY_SECONDS = 1;
/** Unter dieser Auslenkung gilt das Band als gerade. */
export const BAND_STOP_AMPLITUDE = 0.2;
/** Startauslenkung als Anteil der Bandlaenge, mit Grenzen in px. */
export const BAND_AMPLITUDE_RATIO = 0.06;
export const BAND_MIN_AMPLITUDE = 6;
export const BAND_MAX_AMPLITUDE = 11;
const BAND_SEGMENTS = 32;
const MAX_FRAME_DT = 0.05;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Normale senkrecht zum Band. Sie zeigt bevorzugt nach unten (bzw. bei einem
 * senkrechten Band nach rechts), damit der erste Ausschlag immer sichtbar ist.
 */
function bandNormal(ax: number, ay: number, bx: number, by: number): Vec2 {
  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy) || 1;
  let nx = -dy / length;
  let ny = dx / length;
  if (ny < -1e-6 || (Math.abs(ny) <= 1e-6 && nx < 0)) {
    nx = -nx;
    ny = -ny;
  }
  return { x: nx, y: ny };
}

/**
 * Band anlegen. Ohne `amplitude` wird es beim Erscheinen angerissen; mit
 * `amplitude: 0` ist es sofort die gerade, gespannte Linie.
 */
export function createBand(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  options: BandOptions = {},
): BandState {
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const normal = bandNormal(ax, ay, bx, by);
  const amplitude =
    options.amplitude ??
    clamp(length * BAND_AMPLITUDE_RATIO, BAND_MIN_AMPLITUDE, BAND_MAX_AMPLITUDE);
  return {
    ax,
    ay,
    bx,
    by,
    nx: normal.x,
    ny: normal.y,
    amplitude,
    frequency: options.frequency ?? BAND_FREQUENCY_HZ,
    decay: options.decay ?? BAND_DECAY_SECONDS,
    elapsed: 0,
  };
}

/** Aktuelle Auslenkung in px (Vorzeichen = Richtung der Normalen). */
export function bandDisplacement(band: BandState): number {
  if (band.amplitude === 0) return 0;
  const phase = 2 * Math.PI * band.frequency * band.elapsed;
  /*
    Sinus statt Kosinus: beim Uebergeben aus dem geraden Faden startet das
    Band in der Ruhelage (0) und schwingt erst aus, statt schlagartig auf den
    maximalen Bogen zu springen (Ruck beim Loslassen, gemeldet 19.12.).
  */
  return band.amplitude * Math.sin(phase) * Math.exp(-band.elapsed / band.decay);
}

/** Huellkurve der Schwingung: entscheidet, wann das Band stillsteht. */
function bandEnvelope(band: BandState): number {
  return Math.abs(band.amplitude) * Math.exp(-band.elapsed / band.decay);
}

/**
 * Einen Zeitschritt simulieren. Liefert `false`, sobald die Schwingung so
 * klein ist, dass das Band gerade stehen bleibt.
 */
export function stepBand(band: BandState, dtSeconds: number): boolean {
  const dt = clamp(dtSeconds, 0, MAX_FRAME_DT);
  if (dt > 0) band.elapsed += dt;
  return bandEnvelope(band) >= BAND_STOP_AMPLITUDE;
}

function format(value: number): string {
  return (Math.round(value * 1000) / 1000).toString();
}

/** Gerade, gespannte Linie in Prozent der Buehne (viewBox 0 0 100 100). */
export function straightBandPath(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  width: number,
  height: number,
): string {
  const w = width || 1;
  const h = height || 1;
  const toX = (x: number) => (x / w) * 100;
  const toY = (y: number) => (y / h) * 100;
  return `M ${format(toX(ax))} ${format(toY(ay))} L ${format(toX(bx))} ${format(toY(by))}`;
}

/**
 * Band als weicher SVG-Pfad in Prozent der Buehne. Die Enden liegen exakt auf
 * den beiden Kreis-Mittelpunkten; bei kleiner Auslenkung wird der Pfad zur
 * starren geraden Linie.
 */
export function bandPath(band: BandState, width: number, height: number): string {
  const displacement = bandDisplacement(band);
  if (bandEnvelope(band) < BAND_STOP_AMPLITUDE) {
    return straightBandPath(band.ax, band.ay, band.bx, band.by, width, height);
  }

  const w = width || 1;
  const h = height || 1;
  const toX = (x: number) => (x / w) * 100;
  const toY = (y: number) => (y / h) * 100;

  const points: Vec2[] = [];
  for (let index = 0; index <= BAND_SEGMENTS; index += 1) {
    const t = index / BAND_SEGMENTS;
    // Grundmode: an beiden Enden fest, in der Mitte am staerksten.
    const shape = Math.sin(Math.PI * t);
    points.push({
      x: band.ax + (band.bx - band.ax) * t + band.nx * displacement * shape,
      y: band.ay + (band.by - band.ay) * t + band.ny * displacement * shape,
    });
  }
  // Enden exakt festnageln (sin(pi) ist numerisch nicht ganz null).
  points[0] = { x: band.ax, y: band.ay };
  points[points.length - 1] = { x: band.bx, y: band.by };

  const anfang = points[0];
  const ende = points[points.length - 1];
  // Vorher standen hier die Enden fest (`points[0]`/`points[length-1]`).
  if (!anfang || !ende) return "";
  let d = `M ${format(toX(anfang.x))} ${format(toY(anfang.y))}`;
  for (let index = 1; index < points.length - 1; index += 1) {
    const control = points[index];
    const next = points[index + 1];
    if (!control || !next) continue;
    const midX = (control.x + next.x) / 2;
    const midY = (control.y + next.y) / 2;
    d += ` Q ${format(toX(control.x))} ${format(toY(control.y))} ${format(toX(midX))} ${format(toY(midY))}`;
  }
  d += ` L ${format(toX(ende.x))} ${format(toY(ende.y))}`;
  return d;
}

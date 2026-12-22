/**
 * Der Faden der Schnellwahl: Endpunkt als gedaempfte Feder, Biegung als
 * seitliches Nachhinken.
 *
 * Reine Rechnung ueber Zahlen — kein DOM, keine Uhr, kein `requestAnimationFrame`.
 * `now` kommt von aussen (der Frame-Schleife in `RingSearch`), damit die
 * Bewegung reproduzierbar ist. Vorher stand das in der Komponente zwischen
 * Zeigern und Effekten und liess sich nur im Browser beobachten.
 *
 * Einheiten: Prozent der Buehne, Zeit in Sekunden.
 */

/** Zustand des Fadens. */
export interface ThreadState {
  /** Anfang (Kreis, aus dem gezogen wird). */
  ax: number;
  ay: number;
  /** Endpunkt — folgt der Feder. */
  bx: number;
  by: number;
  /** Geschwindigkeit des Endpunkts. */
  vx: number;
  vy: number;
  /** Ziel des Endpunkts (Finger bzw. eingerasteter Kreis). */
  tx: number;
  ty: number;
  /** Seitliche Biegung der Mitte, positiv = rechts der Verbindungslinie. */
  bend: number;
  bendVel: number;
  /** Zeitstempel des letzten Schritts (ms). */
  last: number;
  /** Laufende Frame-Nummer (die Schleife selbst kennt kein `ThreadState`). */
  raf: number;
}

/** Steifigkeit und Daempfung des Endpunkts. */
const K = 200;
const C = 15;
/** Dasselbe fuer die Biegung — weicher, damit sie nachschwingt. */
const KB = 120;
const CB = 8;
/** So weit darf sich der Faden biegen; darueber wird er zur Schleife. */
const BEND_MAX = 16;
/**
 * Schrittweite begrenzen: nach einem Tab-Wechsel ist `dt` sonst riesig und
 * die Feder schiesst durch.
 */
const DT_MAX = 0.032;
const DT_MIN = 0.001;

/** Ein neuer Faden von `a` nach `z`, ruhend. */
export function startThread(ax: number, ay: number, tx: number, ty: number, now: number): ThreadState {
  return { ax, ay, bx: ax, by: ay, vx: 0, vy: 0, tx, ty, bend: 0, bendVel: 0, last: now, raf: 0 };
}

/**
 * Einen Schritt rechnen (semi-implizites Euler). Veraendert `state`.
 *
 * Die Biegung folgt dem seitlichen Nachhinken des Endpunkts: solange der
 * Endpunkt hinter seinem Ziel herlaeuft, zieht es die Mitte zur Seite — wie
 * ein gespannter Faden.
 */
export function stepThread(state: ThreadState, now: number): void {
  const dt = Math.min(DT_MAX, Math.max(DT_MIN, (now - state.last) / 1000));
  state.last = now;

  state.vx += (K * (state.tx - state.bx) - C * state.vx) * dt;
  state.vy += (K * (state.ty - state.by) - C * state.vy) * dt;
  state.bx += state.vx * dt;
  state.by += state.vy * dt;

  const dx = state.bx - state.ax;
  const dy = state.by - state.ay;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const lagPerp = (state.tx - state.bx) * nx + (state.ty - state.by) * ny;
  const bendTarget = Math.max(-BEND_MAX, Math.min(BEND_MAX, -lagPerp * 0.9));
  state.bendVel += (KB * (bendTarget - state.bend) - CB * state.bendVel) * dt;
  state.bend += state.bendVel * dt;
}

/**
 * Ziel setzen, ohne den Endpunkt zu bewegen (langsames Nachziehen beim
 * Ziehen ueber den Ring).
 */
export function aimThread(state: ThreadState, tx: number, ty: number): void {
  state.tx = tx;
  state.ty = ty;
}

/**
 * Ziel setzen UND den Endpunkt direkt dorthin setzen.
 *
 * Fuer die erste Bewegung: sonst haengt der Faden beim Losziehen sichtbar
 * hinterher und wirkt „erst spaeter da" (Wunsch 16.12.).
 */
export function snapThread(state: ThreadState, tx: number, ty: number): void {
  state.tx = tx;
  state.ty = ty;
  state.bx = tx;
  state.by = ty;
  state.vx = 0;
  state.vy = 0;
}

/**
 * Der Faden als quadratische Kurve im `viewBox="0 0 100 100"`.
 *
 * Die Mitte liegt auf der Verbindungslinie, um `bend` senkrecht verschoben.
 */
export function threadPath(state: ThreadState): string {
  const dx = state.bx - state.ax;
  const dy = state.by - state.ay;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const mx = (state.ax + state.bx) / 2 + nx * state.bend;
  const my = (state.ay + state.by) / 2 + ny * state.bend;
  return `M ${state.ax} ${state.ay} Q ${mx} ${my} ${state.bx} ${state.by}`;
}

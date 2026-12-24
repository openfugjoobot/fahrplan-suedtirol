import type { Vec2 } from "./chainBand";

/**
 * Wo die Kreise der Schnellwahl stehen — reine Rechnung, keine DOM-Kenntnis.
 *
 * Vorher lag das mitten in `RingSearch`, zwischen Effekten und Zeigern; die
 * Geometrie hing dadurch an 25 Zustandswerten und liess sich nur im Browser
 * pruefen. Eingang sind die gemessene Buehnenbreite, die Wurzel-Schriftgroesse
 * und die beiden gemessenen Beschriftungshoehen — alles andere ist Arithmetik.
 *
 * Drei Lagen, dieselben Punktfunktionen nach aussen:
 * - Ring (aufgeklappt): Mitte = eigener Standort, aussen die Halte, unten
 *   Lupe und Plus auf freien Plaetzen.
 * - Zeile (`compact`): alles nebeneinander, mit `laneWidth` als Namensbreite.
 * - Waagerecht (nur Mitte und Lupe): eine Reihe, damit kein Kreis uebereinander
 *   steht.
 *
 * Die Buehne wird oben und unten auf den Ring zugeschnitten (`ringHeight`,
 * `toStage`) — sonst bliebe je nach Anzahl der Halte weisse Flaeche uebrig.
 */

/** Mittelpunkt des Rings in Prozent der (quadratischen) Buehne. */
const RING_CENTER = { x: 50, y: 45 };
/**
 * Aufgeklappt steht so viel Hoehe zur Verfuegung, dass fuenf Kreise samt
 * Beschriftung hineinpassen (in rem, damit es mit der Schriftgroesse waechst).
 */
const EXPANDED_STAGE_HEIGHT_REM = 16.319;
/** Platz unter dem tiefsten Kreismittelpunkt fuer Name/Ort (rem). */
const RING_LABEL_ROOM_REM = 3.75;
/**
 * Zugeklappte Zeile: dieselbe Hoehe wie die zugeklappte Suchmaske (zwei
 * 2,75-rem-Felder, 0,375 rem Abstand, oben/unten je 0,375 rem Polster).
 */
const ROW_STAGE_HEIGHT = 5.875;
/** Mindestabstand der Zeile zum Panel-Innenrand (rem). */
const ROW_INSET_REM = 0.2;
/** Kreisdurchmesser in der Zeile: kleine (size-10) bzw. grosse (size-12) Kreise. */
const ROW_DIAMETER_SMALL_REM = 2.5;
const ROW_DIAMETER_BIG_REM = 3;
/** Abstand Kreismitte -> Oberseite der Beschriftung (`top-6`/`top-7`). */
const ROW_LABEL_OFFSET_SMALL_REM = 1.5;
const ROW_LABEL_OFFSET_BIG_REM = 1.75;
/**
 * Hoechstens so weit auseinander: bei wenigen Kreisen standen sie sonst an
 * den Raendern der Leiste (gemeldet 17.12.). Darueber ruecken sie mittig
 * zusammen.
 */
const ROW_STEP_MAX = 96;
/**
 * Waagerechte Zeile (nur eigener Standort und Lupe): so hoch wie die
 * aufgeklappte Suchmaske ohne Favoriten und Verlauf.
 */
const HORIZONTAL_STAGE_HEIGHT_REM = 6.375;
/**
 * Ein paar Pixel Luft über dem obersten Kreis: die markierte Kugel trägt
 * einen 2-px-Ring und einen weichen Schatten. Mit `0` lag beides genau auf
 * der Kante der Bühne und wurde vom einklappenden Raster (`overflow-hidden`)
 * oben abgeschnitten (gemeldet 24.12. im Desktop-Ring).
 */
const RING_PAD_TOP = 8;
/**
 * Fallback-Hoehen der Buehne in rem, solange noch nichts gemessen ist. Der
 * Aufrufer setzt sie im ersten Frame, damit der Wechsel von der Suchmaske
 * nicht erst nach der Messung die Unterkante des Panels verschiebt.
 */
export const STAGE_HEIGHT_CSS = {
  row: `${ROW_STAGE_HEIGHT}rem`,
  horizontal: `${HORIZONTAL_STAGE_HEIGHT_REM}rem`,
  ring: `${EXPANDED_STAGE_HEIGHT_REM}rem`,
} as const;

/** Links und rechts bleibt Platz fuer den Namen (halbe Labelbreite). */
const H_LABEL_HALF = 48;

export interface RingLayoutInput {
  /** Anzahl der Halte am Ring (ohne Mitte, Lupe und Plus). */
  stops: number;
  /** Gibt es das Plus („Neuer Favorit")? Nur aufgeklappt und bei Platz. */
  canAdd: boolean;
  /** Zugeklappt: Kreise in einer Zeile statt im Ring. */
  compact: boolean;
  /** Gemessene Breite der Buehne in px; 0 vor der ersten Messung. */
  stageSize: number;
  /** Wurzel-Schriftgroesse in px (16/18/20 je nach Einstellung). */
  remPx: number;
  /** Gemessene Hoehe der hoechsten Beschriftung im Ring (px, 0 = unbekannt). */
  ringLabelHeightPx: number;
  /** Gemessene Hoehe der hoechsten Beschriftung in der Zeile (px, 0 = unbekannt). */
  rowLabelHeightPx: number;
}

export interface RingLayout {
  /** Buehnenhoehe im Ring (px); 0 solange nicht gemessen. */
  ringHeight: number;
  /** Ringkoordinaten (Prozent des Quadrats) auf die zugeschnittene Buehne legen. */
  toStage: (point: Vec2) => Vec2;
  /** Ringposition in Prozent (`null` = Mitte, `stops` = Lupe, `stops + 1` = Plus). */
  ringSquare: (index: number | null) => Vec2;
  /** Position des eigenen Standorts. */
  herePoint: Vec2;
  /** Position eines Halts. */
  nodePoint: (index: number) => Vec2;
  /** Position der Lupe. */
  searchPoint: Vec2;
  /** Position des Plus (nur aufgeklappt). */
  addPoint: Vec2;
  /** Zugeklappte Zeile: x in Prozent, y in Prozent. */
  rowX: (slot: number) => number;
  rowY: number;
  /** Zugeklappt verkleinerte Kreise (ab sechs Plaetzen). */
  rowSmall: boolean;
  /** Breite eines Platzes in der Zeile (px) fuer die Namen. */
  laneWidth: number | undefined;
  /** Nur Mitte und Lupe: eine waagerechte Reihe statt eines senkrechten Rings. */
  horizontal: boolean;
  horizontalY: number;
  horizontalX: (slot: number) => number;
  /** Namensbreite in der waagerechten Reihe. */
  horizontalLane: number | undefined;
}

export function ringLayout(input: RingLayoutInput): RingLayout {
  const { stops } = input;

  /*
    Positionen in Prozent der Buehne. Zwei Layouts: der Ring (Mitte plus
    Radius) und — zugeklappt — die Zeile, in der Mitte und Halte
    nebeneinander stehen. Faden und Ziehen rechnen mit denselben Werten,
    deshalb funktionieren sie in beiden Zustaenden (Wunsch 16.12.).
  */
  /** Alle Plaetze am Ring — Lupe und ggf. Plus zaehlen mit. */
  const actionCount = 1 + (input.canAdd ? 1 : 0);
  const ringCount = stops + actionCount;
  /*
    Alle Plaetze am Ring liegen gleichmaessig auf dem Kreis, der erste oben.
    Zwei Aktionskugeln teilen sich die unteren Plaetze: das Plus behaelt seinen
    bisherigen Platz „unten bis unten rechts" (Ziel 67,5°), die Lupe sitzt
    daneben unten links (Ziel 112,5°). Zugeklappt gibt es nur die Lupe; sie
    nimmt dann den Platz ein, den vorher das Plus hatte. Die Halte ruecken auf
    die uebrigen Plaetze, der oberste bleibt mittig.
  */
  const slotCount = stops + actionCount;
  const slotAngle = (slot: number) => -90 + (slot * 360) / Math.max(1, slotCount);
  const nearestFreeSlot = (goal: number, belegt: Set<number>): number => {
    let best = -1;
    let bestDistance = Infinity;
    for (let slot = 0; slot < slotCount; slot += 1) {
      if (belegt.has(slot)) continue;
      const distance = Math.abs(((((slotAngle(slot) - goal) % 360) + 540) % 360) - 180);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = slot;
      }
    }
    return best;
  };
  const actionSlots = new Set<number>();
  const plusSlot = input.canAdd ? nearestFreeSlot(67.5, actionSlots) : -1;
  if (plusSlot >= 0) actionSlots.add(plusSlot);
  const searchSlot = nearestFreeSlot(input.canAdd ? 112.5 : 67.5, actionSlots);
  if (searchSlot >= 0) actionSlots.add(searchSlot);
  const stopSlots = Array.from({ length: slotCount }, (_, slot) => slot).filter(
    (slot) => !actionSlots.has(slot),
  );
  const stopAngle = (index: number) => slotAngle(stopSlots[index] ?? index);

  /*
    Radius so waehlen, dass der Ring samt Beschriftung in dieselbe Hoehe passt
    wie die aufgeklappte Suchmaske. Der tiefste Platz liegt je nach Anzahl der
    Halte unterschiedlich weit unten (sin des Winkels); ohne diese Rechnung
    waere der Ring bei vier Halten hoeher als bei fuenf.
  */
  const radiusPx = 1.5 * input.remPx;
  /*
    Der Ringradius nutzt etwas mehr von der Buehne als der alte Festplatz
    (2,5 statt 3,75 rem reserviert) — die Kugeln sitzen dadurch ein Stueck
    weiter aussen. Fuer die tatsaechliche Buehnenhoehe zaehlt weiterhin die
    gemessene Texthoehe: Abstand Kreis -> Text (top-7 = 1,75 rem) plus
    Textblock. So waechst die Buehne bei langen Namen nach unten, statt den
    Ring zu schrumpfen oder den Text in die Filterleiste laufen zu lassen.
  */
  const radiusLabelRoom = 2.5 * input.remPx;
  const fallbackRingLabelHeight =
    RING_LABEL_ROOM_REM * input.remPx - ROW_LABEL_OFFSET_BIG_REM * input.remPx;
  const labelRoom =
    ROW_LABEL_OFFSET_BIG_REM * input.remPx +
    (input.ringLabelHeightPx > 0 ? input.ringLabelHeightPx : fallbackRingLabelHeight);
  const targetStageHeight = EXPANDED_STAGE_HEIGHT_REM * input.remPx;
  const maxSin = Math.max(
    0,
    ...Array.from({ length: slotCount }, (_, slot) => Math.sin((slotAngle(slot) * Math.PI) / 180)),
  );
  const rawRadius =
    input.stageSize > 0
      ? ((targetStageHeight - radiusPx - radiusLabelRoom) * 100) /
        (input.stageSize * (1 + maxSin))
      : 32;
  const ringRadius = Math.max(18, Math.min(40, rawRadius));

  const pointAt = (angleDeg: number) => {
    const angle = (angleDeg * Math.PI) / 180;
    return {
      x: RING_CENTER.x + ringRadius * Math.cos(angle),
      y: RING_CENTER.y + ringRadius * Math.sin(angle),
    };
  };

  /**
   * Ringposition in Prozent der quadratischen Zeichenflaeche (`null` = Mitte).
   * `index === stops` ist die Lupe, `stops + 1` (nur
   * aufgeklappt) das Plus.
   */
  const ringSquare = (index: number | null) => {
    if (index === null) return { x: RING_CENTER.x, y: RING_CENTER.y };
    if (index === stops) return pointAt(slotAngle(searchSlot));
    if (input.canAdd && index === stops + 1) return pointAt(slotAngle(plusSlot));
    return pointAt(stopAngle(index));
  };
  /*
    Die Buehne wird oben und unten auf den Ring zugeschnitten: sonst bleibt je
    nach Anzahl der Halte eine weisse Flaeche uebrig (bei drei Kreisen lag der
    tiefste bei 62 %, darunter war nichts). Gerechnet wird in Pixeln, weil der
    Platz fuer den Namen darunter fest ist (Wunsch 17.12.).
  */
  const ringYs = [
    (ringSquare(null).y / 100) * input.stageSize,
    ...Array.from({ length: stops }, (_, index) => (ringSquare(index).y / 100) * input.stageSize),
    (ringSquare(stops).y / 100) * input.stageSize,
    ...(input.canAdd ? [(ringSquare(stops + 1).y / 100) * input.stageSize] : []),
  ];
  /*
    Der oberste Kreis braucht seinen Radius — sonst steht er oben ueber.
    Ein negativer Versatz schiebt ihn gerade so weit nach unten in die Buehne
    (bei wenigen Halten mit kleinerem Winkel).
  */
  const ringShift =
    input.stageSize > 0 ? Math.min(...ringYs) - radiusPx - RING_PAD_TOP : 0;
  const ringHeight =
    input.stageSize > 0
      ? Math.max(
          targetStageHeight,
          Math.round((Math.max(...ringYs) + labelRoom - ringShift) * 100) / 100,
        )
      : 0;
  /** Ringkoordinaten (Prozent des Quadrats) auf die zugeschnittene Buehne legen. */
  const toStage = (point: { x: number; y: number }) => {
    if (input.stageSize === 0 || ringHeight === 0) return point;
    return {
      x: point.x,
      y: (((point.y / 100) * input.stageSize - ringShift) / ringHeight) * 100,
    };
  };

  /* Zeile: eigener Standort + Halte + Lupe (+ aufgeklappt das Plus). */
  const rowCount = stops + 1 + 1 + (input.canAdd ? 1 : 0);
  /*
    Zugeklappt nur dann verkleinern, wenn die Zeile voll ist. Bis fuenf
    Kreise bleiben sie gross — erst ab sechs wird verkleinert (Wunsch 18.12.).
  */
  const rowSmall = input.compact && rowCount > 5;
  const largeCircle = ROW_DIAMETER_BIG_REM * input.remPx;
  const rowCircle =
    (rowSmall ? ROW_DIAMETER_SMALL_REM : ROW_DIAMETER_BIG_REM) * input.remPx;
  const rowInset = ROW_INSET_REM * input.remPx;
  const rowStageHeight = ROW_STAGE_HEIGHT * input.remPx;
  /*
    Vertikal die ganze Gruppe (Kreis + Beschriftung bis zur letzten Zeile)
    mittig in die Buehne legen. Die Hoehe der Beschriftung wird nach dem
    Layout gemessen (max. zwei Zeilen Name + Ort, siehe globals.css); der
    Schaetzwert gilt nur fuer den allerersten Frame.
  */
  const rowLabelOffset =
    (rowSmall ? ROW_LABEL_OFFSET_SMALL_REM : ROW_LABEL_OFFSET_BIG_REM) * input.remPx;
  const fallbackLabelHeight = rowSmall
    ? 3 * 9 * 1.15
    : 2 * 0.75 * input.remPx * 1.25 + 11 * 1.25;
  const rowLabelHeight =
    input.compact && input.rowLabelHeightPx > 0 ? input.rowLabelHeightPx : fallbackLabelHeight;
  const rowCenterY =
    (rowStageHeight + rowCircle / 2 - rowLabelOffset - rowLabelHeight) / 2;
  const rowY = (rowCenterY / rowStageHeight) * 100;
  /*
    Zeile: die Kreise nutzen die Panelbreite bis auf einen kleinen Rand und
    verteilen sich gleichmaessig; der Abstand richtet sich nach dem
    tatsaechlichen (rem-skalierten) Kreisdurchmesser, damit sie sich bei
    grosser Schrift nicht ueberlappen (gemeldet 18.12.).
  */
  const rowStep =
    rowCount > 1
      ? Math.min(
          ROW_STEP_MAX,
          Math.max(0, (input.stageSize - rowInset * 2 - rowCircle) / (rowCount - 1)),
        )
      : 0;
  /* Zugeklappt stehen die Kreise mittig, hoechstens `ROW_STEP_MAX` auseinander. */
  const rowStart = (input.stageSize - (rowStep * (rowCount - 1) + rowCircle)) / 2 + rowCircle / 2;
  const rowX = (slot: number) =>
    input.stageSize > 0 ? ((rowStart + slot * rowStep) / input.stageSize) * 100 : ((slot + 1) / (rowCount + 1)) * 100;
  /*
    Nur wenige Kreise (eigener Standort und die Lupe): Der Ring waere eine
    senkrechte Reihe (oben, Mitte, unten). Dann lieber nebeneinander. Ab drei
    aeusseren Kreisen steht die Mitte in der Mitte und die uebrigen liegen als
    Dreieck darum (Wunsch 17.12.).
  */
  const horizontal = ringCount <= 2;
  /*
    Waagerechte Zeile: Kreismitte so legen, dass Kreis (oben 1,5 rem) und
    Beschriftung (unten 1,75 rem Abstand plus gemessene Texthoehe) mittig in
    der Buehne stehen. Die gemessene Hoehe kommt nach dem ersten Layout; bis
    dahin gelten zwei Zeilen fuer „Favorit hinzufuegen".
  */
  const horizontalStageHeight = HORIZONTAL_STAGE_HEIGHT_REM * input.remPx;
  const horizontalRadius = 1.5 * input.remPx;
  const horizontalLabelHeight =
    input.ringLabelHeightPx > 0 ? input.ringLabelHeightPx : 2 * input.remPx;
  const horizontalCenterY =
    (horizontalStageHeight +
      horizontalRadius -
      (ROW_LABEL_OFFSET_BIG_REM * input.remPx + horizontalLabelHeight)) /
    2;
  const horizontalY =
    horizontalStageHeight > 0
      ? (horizontalCenterY / horizontalStageHeight) * 100
      : 32;
  /**
   * Zeile fuer wenige Kreise: mittig, hoechstens 110 px Abstand. Links und
   * rechts bleibt Platz fuer den Namen (halbe Labelbreite), sonst schneidet
   * der Kartenrand „Mein Standort" ab.
   */
  const hRow = (() => {
    const usable = Math.max(largeCircle, input.stageSize - 2 * H_LABEL_HALF - largeCircle);
    const step = rowCount > 1 ? Math.min(110, usable / (rowCount - 1)) : 0;
    const total = step * (rowCount - 1) + largeCircle;
    const start = (input.stageSize - total) / 2 + largeCircle / 2;
    return {
      x: (slot: number) =>
        input.stageSize > 0 ? ((start + slot * step) / input.stageSize) * 100 : ((slot + 1) / (rowCount + 1)) * 100,
      /** Namen duerfen sich nicht ueberlagern: ein Platz ist so breit wie der Abstand. */
      lane: input.stageSize > 0 ? Math.max(largeCircle, Math.floor(step)) : undefined,
    };
  })();
  const nodePoint = (index: number) =>
    input.compact
      ? { x: rowX(index + 1), y: rowY }
      : horizontal
        ? { x: hRow.x(index + 1), y: horizontalY }
        : toStage(ringSquare(index));
  /** Die Lupe sitzt direkt nach den Halten (Ring wie Zeile). */
  const searchPoint = input.compact
    ? { x: rowX(stops + 1), y: rowY }
    : horizontal
      ? { x: hRow.x(stops + 1), y: horizontalY }
      : toStage(ringSquare(stops));
  /** Das Plus sitzt am letzten Platz — nur aufgeklappt (Ring wie Zeile). */
  const addPoint = input.compact
    ? { x: rowX(stops + 2), y: rowY }
    : horizontal
      ? { x: hRow.x(stops + 2), y: horizontalY }
      : toStage(ringSquare(stops + 1));
  /**
   * Breite eines Platzes in der Zeile in px — die Namen duerfen sich nicht
   * ueberlagern, aber auch nicht ueber den Panelrand hinauslaufen. Bei sehr
   * wenigen Kreisen bleibt dafuer Luft zum Kartenpolster (Wunsch 18.12.).
   */
  const laneWidth =
    input.stageSize > 0
      ? Math.min(
          120,
          Math.max(rowCircle, Math.floor(Math.min(rowStep, rowCircle + 4 * rowInset))),
        )
      : undefined;
  return {
    ringHeight,
    toStage,
    ringSquare,
    herePoint: input.compact
      ? { x: rowX(0), y: rowY }
      : horizontal
        ? { x: hRow.x(0), y: horizontalY }
        : toStage(ringSquare(null)),
    nodePoint,
    searchPoint,
    addPoint,
    rowX,
    rowY,
    rowSmall,
    laneWidth,
    horizontal,
    horizontalY,
    horizontalX: hRow.x,
    horizontalLane: hRow.lane,
  };
}

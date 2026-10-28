/**
 * Die `data-*`-Verträge der Blaetter — an einer Stelle, statt als String-Literal
 * in sechs Komponenten, zwei Hooks und einem halben Dutzend E2E-Specs.
 *
 * Sie sind keine Kosmetik: sie entscheiden, was ein Tipp tut (aufziehen, Zeile
 * wählen, Knopf treffen), wo der Scroller liegt und wie Karte und Overlay das
 * Blatt erkennen. Wer einen Marker umbenennt, bricht Verhalten still — TypeScript
 * merkt es nur, solange die Attribute diese Konstanten benutzen.
 *
 * Bewusst NICHT umgestellt: `data-sheet-state`, `data-snap` und `data-dragging`.
 * Die liest Playwright als Attribute (`toHaveAttribute("data-snap", ...)`), ein
 * spreizender Spread würde den Specs nichts bringen, und `data-sheet-state`
 * kommt aus `useSheetPresence` als reiner Wert. Sie stehen hier trotzdem
 * dokumentiert, damit die Liste vollständig ist.
 */

/** Kopf des Blattes: Tippen hier zieht nicht auf (X, Titel, Aktionen). */
export const SHEET_HEAD = "data-sheet-head";
/** Fläche, die einen Tipp als „ganz aufziehen" gelten lässt. */
export const SHEET_LIFT = "data-sheet-lift";
/** Zeile mit eigener Aktion: zieht NICHT auf, sonst blitzt das Blatt kurz auf. */
export const SHEET_ROW = "data-sheet-row";
/** Scrollcontainer des Blattes (`SheetBody`) — Inhalte holen sich hier ihre Position. */
export const SHEET_BODY = "data-sheet-body";
/** Bedienbare Fläche über der klickdurchlässigen Kartenebene. */
export const MAP_OVERLAY = "data-map-overlay";
/** Testkennung jedes `DragSheet` (Karte, Geometrie und E2E hängen daran). */
export const DRAG_SHEET_TESTID = "drag-sheet";
/** Griff-Lasche: Geste am Griff gehört dem Ziehen, nicht dem Aufziehen. */
export const DRAG_HANDLE_TESTID = "drag-handle";

/** Selektoren für `closest`/`querySelector` — abgeleitet, nie getippt. */
export const SEL = {
  sheetHead: `[${SHEET_HEAD}]`,
  sheetRow: `[${SHEET_ROW}]`,
  sheetLift: `[${SHEET_LIFT}]`,
  sheetBody: `[${SHEET_BODY}]`,
  mapOverlay: `[${MAP_OVERLAY}]`,
  dragSheet: `[data-testid='${DRAG_SHEET_TESTID}']`,
  dragHandle: `[data-testid='${DRAG_HANDLE_TESTID}']`,
} as const;

"use client";

import { useEffect, useRef } from "react";

/**
 * Tastatur-Verhalten für Dialoge: Escape, Fokustrap, Fokus-Rückgabe.
 *
 * Vorher stand nur `aria-modal="true"` an der Fläche (`Sheet`), ohne dass
 * irgendetwas dazu passte: Der Fokus blieb auf der Zeile HINTER dem Dialog,
 * Tab lief weiter durch die Liste, Escape schloss nichts, und nach dem
 * Schließen lag der Fokus auf `<body>` (gemessen 07.12.).
 *
 * Regeln:
 *   - `modal`: Fokus wandert beim Öffnen hinein und wird mit Tab darin
 *     gehalten. Nur für Flächen, die die Seite wirklich blockieren.
 *   - Ohne `modal` (Detail auf dem Desktop, das neben der Liste steht):
 *     kein Trap — man muss zwischen Liste und Detail wechseln können.
 *   - Escape schließt immer, und zwar nur den OBERSTEN Dialog: Die Preise
 *     liegen über dem Detail, ein Escape darf nicht beide schließen.
 *   - Beim Schließen geht der Fokus zurück an das Element, das den Dialog
 *     geöffnet hat. Weicht die Liste dem Detail (unter 1332 px), ist sie in
 *     diesem Moment noch ausgeblendet — dann wird es nach dem Austritt
 *     erneut versucht.
 */

/** Fokussierbare Elemente in Dokumentreihenfolge (ohne `tabindex="-1"`). */
const FOKUSIERBAR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Zuletzt angeklicktes Element, das einen Dialog öffnet.
 *
 * Der Fokus geht beim Öffnen verloren, sobald der Auslöser im selben Render
 * ausgeblendet wird (unter 1332 px weicht die Liste dem Detail). Dann steht in
 * `document.activeElement` schon `<body>`, und beim Schließen wüsste niemand,
 * wohin der Fokus zurück soll. Deshalb merkt sich der Auslöser sich selbst im
 * Klick — mit Zeitstempel, damit ein alter Eintrag keinen späteren Dialog
 * kapert.
 */
let fokusQuelle: { element: HTMLElement; zeit: number } | null = null;

export function merkeFokusQuelle(): void {
  const el = document.activeElement;
  fokusQuelle = el instanceof HTMLElement ? { element: el, zeit: Date.now() } : null;
}

function nimmFokusQuelle(): HTMLElement | null {
  const eintrag = fokusQuelle;
  fokusQuelle = null;
  if (!eintrag || Date.now() - eintrag.zeit > 1000) return null;
  return eintrag.element.isConnected ? eintrag.element : null;
}

/** Stapel der offenen Dialoge — der letzte ist der oberste. */
const stapel: HTMLElement[] = [];

/**
 * Ist das Element (auch nach CSS) wirklich sichtbar?
 *
 * `checkVisibility` berücksichtigt auch `display: none` an einem Vorfahren —
 * genau der Fall, den wir brauchen: unter 1332 px weicht die Liste dem Detail,
 * und der Fokus darf nicht in eine ausgeblendete Spalte zurück. In jsdom gibt
 * es die Methode nicht; dort gilt das Element als sichtbar (Tests haben kein
 * Layout).
 */
function sichtbar(el: HTMLElement): boolean {
  if (!el.isConnected) return false;
  const check = (el as HTMLElement & { checkVisibility?: (optionen?: object) => boolean }).checkVisibility;
  if (typeof check === "function") return check.call(el, { visibilityProperty: true });
  return true;
}

export function fokussierbar(el: HTMLElement): HTMLElement[] {
  return [...el.querySelectorAll<HTMLElement>(FOKUSIERBAR)].filter(sichtbar);
}

/**
 * Fokussiert ein Element, sobald es wirklich sichtbar ist.
 *
 * Nötig, weil die Liste unter 1332 px erst nach der Austrittsanimation des
 * Details wieder erscheint (`SheetStage` hält den Inhalt ~300 ms im Baum).
 * Ein sofortiger `focus()` liefe ins Leere und der Fokus bliebe auf `<body>`.
 * Gibt nach ~600 ms auf — dann gibt es nichts zu fokussieren.
 */
export function fokussierenWennSichtbar(find: () => HTMLElement | null): void {
  const sofort = find();
  if (sofort && sichtbar(sofort)) {
    sofort.focus({ preventScroll: true });
    return;
  }
  let versuche = 0;
  const timer = window.setInterval(() => {
    versuche += 1;
    const el = find();
    if (el && sichtbar(el)) {
      window.clearInterval(timer);
      el.focus({ preventScroll: true });
      return;
    }
    if (versuche > 12) window.clearInterval(timer);
  }, 50);
}

export function useDialog({
  aktiv,
  modal,
  onClose,
}: {
  /** Liegt die Fläche im Baum (auch während der Austrittsanimation)? */
  aktiv: boolean;
  /** Seite blockieren (Fokus hinein + Trap)? */
  modal: boolean;
  /** Escape und der Schließen-Knopf rufen das hier. */
  onClose?: () => void;
}): React.RefObject<HTMLElement | null> {
  const ref = useRef<HTMLElement | null>(null);
  // Immer der aktuelle Handler — der Effekt soll nicht bei jeder Render-Runde neu binden.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const el = ref.current;
    if (!aktiv || !el) return;

    const vorher =
      nimmFokusQuelle() ??
      (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    stapel.push(el);

    /*
      Fokus hinein: der erste Knopf (meist „Schließen") ist die verlässlichste
      Landestelle. `preventScroll`, damit die Karte nicht springt.

      Auch ohne `modal`: Ist der Auslöser beim Öffnen schon verschwunden (unter
      1332 px weicht die Liste dem Detail, und der Fokus fiel dabei auf
      `<body>`), muss der Fokus mit in die neue Fläche — sonst beginnt die
      Tastatur wieder beim Skip-Link.
    */
    const ausloeserWeg = !vorher || vorher === document.body || !sichtbar(vorher);
    if (modal || ausloeserWeg) {
      const ziel = el.querySelector<HTMLElement>("[data-dialog-focus]") ?? fokussierbar(el)[0] ?? el;
      ziel.focus({ preventScroll: true });
    }

    const onKey = (event: KeyboardEvent) => {
      // Nur der oberste Dialog reagiert (Preise über Detail, Meldungen über allem).
      if (stapel[stapel.length - 1] !== el) return;

      if (event.key === "Escape") {
        if (!closeRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }

      if (!modal || event.key !== "Tab") return;
      const kandidaten = fokussierbar(el);
      if (kandidaten.length === 0) {
        event.preventDefault();
        return;
      }
      const erster = kandidaten[0];
      const letzter = kandidaten[kandidaten.length - 1];
      const jetzt = document.activeElement;
      // Leerer Dialog: nichts zu halten.
      if (!erster || !letzter) return;

      if (event.shiftKey) {
        if (jetzt === erster || jetzt === el || !el.contains(jetzt)) {
          event.preventDefault();
          letzter.focus({ preventScroll: true });
        }
        return;
      }
      if (jetzt === letzter) {
        event.preventDefault();
        erster.focus({ preventScroll: true });
      }
    };

    // Capture: der Dialog schließt, bevor ein Element darunter die Taste sieht.
    document.addEventListener("keydown", onKey, true);

    return () => {
      document.removeEventListener("keydown", onKey, true);
      const index = stapel.indexOf(el);
      if (index >= 0) stapel.splice(index, 1);

      if (!vorher || !document.contains(vorher)) return;
      const jetzt = document.activeElement;
      /*
        Nur zurückgeben, wenn der Fokus noch im Dialog oder nirgends steht.
        Hat der Nutzer inzwischen woanders hingeklickt, bleibt es dort.
      */
      const darfZurueck = !jetzt || jetzt === document.body || jetzt === el || el.contains(jetzt);
      if (!darfZurueck) return;

      if (sichtbar(vorher)) {
        vorher.focus({ preventScroll: true });
        return;
      }
      /*
        Ausgeblendet: Unter 1332 px weicht die Liste dem Detail und ist erst
        nach der Austrittsanimation wieder da. Bis dahin ein paar Mal
        versuchen, dann aufgeben.
      */
      fokussierenWennSichtbar(() => (document.contains(vorher) ? vorher : null));
    };
  }, [aktiv, modal]);

  return ref;
}

"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { useT } from "@/i18n/provider";
import type { Stop } from "@/domain/stop";
import { placePrefix, stripPlacePrefix } from "@/lib/efaPlace";
import { storage } from "@/lib/storage";
import { Icon } from "@/components/ui/Icon";
import { stopIcon } from "@/components/ui/stopIcon";
import { cn } from "@/lib/cn";
import { STOP_NODE_BASE, STOP_NODE_IDLE } from "./stopNode";

interface DragState {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  active: boolean;
  order: Stop[];
  original: Stop[];
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  /** Zellrechtecke beim Start — bleiben waehrend des Ziehens fest. */
  cellRects: DOMRect[];
  pendingX: number;
  pendingY: number;
  frame: number | null;
}

interface DragGhost {
  id: string;
  x: number;
  y: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}

const DRAG_THRESHOLD = 8;
/** Dauer fuer das Nachrutschen der anderen Favoriten und das Ablegen. */
const REORDER_MS = 180;
const DROP_MS = 190;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true
  );
}

/** Die starke Ausblendkurve des Designsystems (aus tokens.css). */
function easeOutCurve(): string {
  if (typeof window === "undefined") return "cubic-bezier(0.2, 0.9, 0.2, 1)";
  const value = window
    .getComputedStyle(document.documentElement)
    .getPropertyValue("--ease-out")
    .trim();
  return value || "cubic-bezier(0.2, 0.9, 0.2, 1)";
}

function cancelAnimations(el: Element): void {
  if (typeof el.getAnimations !== "function") return;
  for (const animation of el.getAnimations()) {
    if (animation.playState === "running" || animation.playState === "paused") {
      animation.cancel();
    }
  }
}

/**
 * Favoriten auf der Suchkarte — dieselben runden Kugeln wie in der
 * Schnellwahl, hier aber mit dem Textlabel rechts daneben. Alles lokal:
 * kein Konto, keine Synchronisierung.
 *
 * Zugeklappt stehen die Kugeln mit Label in EINER scrollbaren Zeile und
 * lassen sich per „…“ umbrechend aufklappen; dort lassen sie sich per Ziehen
 * umsortieren. Die neue Reihenfolge landet in `fahrplan:favorites` und
 * bestimmt auch die Plaetze im Ring.
 */
let favoritesCache: Stop[] | null = null;
let favoritesMountedBefore = false;

function favoriteText(stop: Stop): { name: string; place: string } {
  const place = stop.place ?? placePrefix(stop.name) ?? "";
  return { name: stripPlacePrefix(stop.name, place), place };
}

export function FavoriteChips({ onPick }: { onPick: (stop: Stop) => void }) {
  const t = useT();
  const [favorites, setFavorites] = useState<Stop[]>(() =>
    favoritesMountedBefore && typeof window !== "undefined"
      ? storage.favorites()
      : (favoritesCache ?? []),
  );
  const [expanded, setExpanded] = useState(false);
  const [dragGhost, setDragGhost] = useState<DragGhost | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragRef = useRef<DragState | null>(null);
  const favoritesRef = useRef(favorites);
  favoritesRef.current = favorites;
  /** Positionen vor einer Umsortierung fuer die FLIP-Animation. */
  const flipFirstRef = useRef<Map<string, DOMRect> | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    favoritesMountedBefore = true;
    favoritesCache = favorites;
  }, [favorites]);

  // Erst nach dem Mounten lesen und bei Fenster-Fokus auffrischen:
  // der Stern im Autocomplete schreibt direkt in den Speicher.
  useEffect(() => {
    const sync = () => {
      // Waehrend des Ziehens gehoert die Liste dem Finger, nicht dem Intervall.
      if (dragRef.current?.active) return;
      setFavorites(storage.favorites());
    };
    sync();
    window.addEventListener("focus", sync);
    const interval = window.setInterval(sync, 1500);
    return () => {
      window.removeEventListener("focus", sync);
      window.clearInterval(interval);
    };
  }, []);

  /*
    Andere Favoriten gleiten an ihren neuen Platz, statt beim Umsortieren
    kurz zu springen: vorherige Bildpositionen merken, nach dem Commit die
    Differenz als kurze WAAPI-Animation von alt nach neu abspielen.
  */
  useLayoutEffect(() => {
    const first = flipFirstRef.current;
    if (!first) return;
    flipFirstRef.current = null;
    const reduced = prefersReducedMotion();
    const easing = easeOutCurve();
    itemRefs.current.forEach((el, id) => {
      const before = first.get(id);
      if (!before) return;
      cancelAnimations(el);
      const after = el.getBoundingClientRect();
      const dx = before.left - after.left;
      const dy = before.top - after.top;
      if (
        reduced ||
        typeof el.animate !== "function" ||
        (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5)
      ) {
        return;
      }
      el.animate(
        [
          { transform: `translate3d(${dx}px, ${dy}px, 0)` },
          { transform: "translate3d(0, 0, 0)" },
        ],
        { duration: REORDER_MS, easing },
      );
    });
  }, [favorites]);

  useEffect(() => {
    if (!expanded) return;
    const captureRects = () => {
      const map = new Map<string, DOMRect>();
      itemRefs.current.forEach((el, id) => {
        map.set(id, el.getBoundingClientRect());
      });
      return map;
    };

    const onMove = (event: PointerEvent) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== event.pointerId) return;
      const dx = event.clientX - d.startX;
      const dy = event.clientY - d.startY;
      if (!d.active) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        d.active = true;
        suppressClickRef.current = true;
        setDragGhost({
          id: d.id,
          x: event.clientX,
          y: event.clientY,
          offsetX: d.offsetX,
          offsetY: d.offsetY,
          width: d.width,
          height: d.height,
        });
      }
      if (event.cancelable) event.preventDefault();

      d.pendingX = event.clientX;
      d.pendingY = event.clientY;
      if (d.frame == null) {
        d.frame = requestAnimationFrame(() => {
          const current = dragRef.current;
          if (!current) return;
          current.frame = null;
          setDragGhost((ghost) =>
            ghost && ghost.id === current.id
              ? { ...ghost, x: current.pendingX, y: current.pendingY }
              : ghost,
          );
        });
      }

      // Zielzelle ueber die beim Start gemessenen Rechtecke bestimmen —
      // laufende Gleit-Animationen verfaelschen die Positionen nicht.
      let target = -1;
      let best = Number.POSITIVE_INFINITY;
      for (let index = 0; index < d.cellRects.length; index += 1) {
        const rect = d.cellRects[index];
        const inside =
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom;
        const distance = inside
          ? 0
          : Math.hypot(
              event.clientX - (rect.left + rect.width / 2),
              event.clientY - (rect.top + rect.height / 2),
            );
        if (distance < best) {
          best = distance;
          target = index;
        }
      }
      const current = d.order.findIndex((stop) => stop.id === d.id);
      if (target < 0 || current < 0 || target === current) return;
      flipFirstRef.current = captureRects();
      const next = d.order.slice();
      const [moved] = next.splice(current, 1);
      next.splice(target, 0, moved);
      d.order = next;
      setFavorites(next);
    };

    const onEnd = (event: PointerEvent) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== event.pointerId) return;
      dragRef.current = null;
      if (d.frame != null) {
        cancelAnimationFrame(d.frame);
        d.frame = null;
      }
      if (!d.active) return;

      const cancelled = event.type === "pointercancel";
      if (cancelled) {
        flipFirstRef.current = captureRects();
      }
      const next = storage.setFavorites(cancelled ? d.original : d.order);
      setFavorites(next);

      const finalOrder = cancelled ? d.original : d.order;
      const targetIndex = finalOrder.findIndex((stop) => stop.id === d.id);
      const targetRect = targetIndex >= 0 ? d.cellRects[targetIndex] : null;
      const overlay = overlayRef.current;
      const finish = () =>
        setDragGhost((ghost) => (ghost && ghost.id === d.id ? null : ghost));

      if (
        targetRect &&
        overlay &&
        typeof overlay.animate === "function" &&
        !prefersReducedMotion()
      ) {
        const fromX = d.pendingX - d.offsetX;
        const fromY = d.pendingY - d.offsetY;
        const animation = overlay.animate(
          [
            { transform: `translate3d(${fromX}px, ${fromY}px, 0) scale(1.03)` },
            {
              transform: `translate3d(${targetRect.left}px, ${targetRect.top}px, 0) scale(1)`,
            },
          ],
          { duration: DROP_MS, easing: easeOutCurve(), fill: "forwards" },
        );
        if (animation.finished?.then) {
          animation.finished.then(finish).catch(finish);
        } else {
          finish();
        }
      } else {
        finish();
      }

      if (suppressTimerRef.current != null) window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false;
        suppressTimerRef.current = null;
      }, 250);
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
    };
  }, [expanded]);

  useEffect(
    () => () => {
      if (suppressTimerRef.current != null) window.clearTimeout(suppressTimerRef.current);
      const d = dragRef.current;
      if (d?.frame != null) cancelAnimationFrame(d.frame);
    },
    [],
  );

  if (favorites.length === 0) return null;

  const favorite = (stop: Stop, fill = false) => {
    const { name, place } = favoriteText(stop);
    return (
      <div
        className={cn(
          "inline-flex min-w-0 max-w-full items-center gap-2",
          fill && "flex w-full",
        )}
      >
        <button
          type="button"
          onClick={() => onPick(stop)}
          title={stop.name}
          className={cn(
            "group inline-flex min-w-0 items-center gap-2.5 rounded-full text-left",
            fill ? "flex-1" : "max-w-full",
          )}
        >
          <span
            className={cn(
              STOP_NODE_BASE,
              STOP_NODE_IDLE,
              "size-10 shrink-0 group-hover:border-[var(--brand)] group-hover:ring-2 group-hover:ring-[var(--brand-soft)] group-active:scale-95",
            )}
          >
            <Icon name={stopIcon(stop)} size={16} className="shrink-0" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-xs font-semibold leading-tight text-[var(--ink)]">
              {name}
            </span>
            {place ? (
              <span className="block truncate text-[0.6875rem] leading-tight text-[var(--ink-muted)]">
                {place}
              </span>
            ) : null}
          </span>
        </button>
        <button
          type="button"
          aria-label={t("search.favoritesRemove", { name: stop.name })}
          title={t("search.favoritesRemove", { name: stop.name })}
          onClick={() => setFavorites(storage.toggleFavorite(stop))}
          className="grid size-7 shrink-0 place-items-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
        >
          <Icon name="x" size={13} />
        </button>
      </div>
    );
  };

  const startDrag = (event: ReactPointerEvent<HTMLDivElement>, id: string) => {
    if (dragRef.current || event.button !== 0) return;
    const items = [
      ...(listRef.current?.querySelectorAll<HTMLElement>("[data-favorite-id]") ?? []),
    ];
    // Laufende Gleit Animationen stoppen, damit die Zellrechtecke stimmen.
    items.forEach((el) => cancelAnimations(el));
    const cellRects = items.map((el) => el.getBoundingClientRect());
    const source =
      items.find((el) => el.dataset.favoriteId === id) ?? event.currentTarget;
    const rect = source.getBoundingClientRect();
    const order = favoritesRef.current.slice();
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      order,
      original: order,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      width: rect.width,
      height: rect.height,
      cellRects,
      pendingX: event.clientX,
      pendingY: event.clientY,
      frame: null,
    };
  };

  const stopClickAfterDrag = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    if (suppressTimerRef.current != null) {
      window.clearTimeout(suppressTimerRef.current);
      suppressTimerRef.current = null;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  // Zugeklappt: alle Favoriten als Kugel mit Label rechts in EINER
  // scrollbaren Zeile. Der „…“-Knopf ist Teil der Kette und taucht erst am
  // Ende auf; ein Klick klappt die ganze Liste umbrechend auf.
  if (!expanded) {
    return (
      <div className="mt-3">
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{t("search.favorites")}</p>
        <div className="flex items-center gap-1.5">
          <ul className="fav-scroll flex min-w-0 flex-1 items-center gap-3 overflow-x-auto pb-0.5">
            {favorites.map((stop) => (
              <li key={stop.id} className="shrink-0">
                {favorite(stop)}
              </li>
            ))}
            {favorites.length > 3 && (
              <li className="shrink-0">
                <button
                  type="button"
                  aria-label={t("search.favoritesShowAll", { count: favorites.length })}
                  aria-expanded={false}
                  onClick={() => setExpanded(true)}
                  className={cn(
                    STOP_NODE_BASE,
                    "size-10 shrink-0 border-dashed border-[var(--line)] bg-[var(--surface)] text-sm leading-none text-[var(--ink-muted)] hover:border-[var(--brand)] hover:text-[var(--brand)]",
                  )}
                >
                  <span aria-hidden="true">…</span>
                </button>
              </li>
            )}
          </ul>
        </div>
      </div>
    );
  }

  const dragStop = dragGhost
    ? favorites.find((stop) => stop.id === dragGhost.id) ?? null
    : null;
  const dragId = dragGhost?.id ?? null;

  // Aufgeklappt: dieselben Kugeln mit Label rechts, umbrechend und per
  // Ziehen umsortierbar.
  return (
    <>
      <div className="mt-3">
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{t("search.favorites")}</p>
        <div
          ref={listRef}
          /*
            Aufgeklappt als Raster: jede Spalte ist mindestens 8 rem breit,
            darum stehen auf dem Telefon normal zwei Favoriten nebeneinander
            (bei sehr schmaler Breite oder grosser Schrift einer) und am
            Desktop ggf. mehr. Die Hoehe bleibt begrenzt und scrollt intern,
            sonst schiebt eine lange Favoritenliste die ganze Suchmaske nach
            unten in die Blaetter hinein (gemeldet 19.12.).
          */
          className="-mr-1 grid max-h-[9.5rem] grid-cols-[repeat(auto-fill,minmax(min(100%,8rem),1fr))] gap-x-3 gap-y-2 overflow-y-auto overscroll-contain pr-1"
          onClickCapture={stopClickAfterDrag}
        >
          {favorites.map((stop) => (
            <div
              key={stop.id}
              ref={(el) => {
                if (el) itemRefs.current.set(stop.id, el);
                else itemRefs.current.delete(stop.id);
              }}
              data-favorite-id={stop.id}
              data-dragging={dragId === stop.id ? "true" : undefined}
              onPointerDown={(event) => startDrag(event, stop.id)}
              className={cn(
                "min-w-0 touch-none select-none cursor-grab active:cursor-grabbing",
                dragId === stop.id &&
                  "relative z-10 rounded-[var(--radius-field)] bg-[var(--canvas)] ring-1 ring-inset ring-[var(--line)] [&>*]:invisible",
              )}
            >
              {favorite(stop, true)}
            </div>
          ))}
        </div>
      </div>
      {dragGhost && dragStop && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={overlayRef}
              aria-hidden="true"
              inert
              data-testid="favorite-drag-ghost"
              className="pointer-events-none fixed left-0 top-0 z-[70] flex items-center rounded-[var(--radius-field)] bg-[var(--surface)] shadow-[var(--shadow-sheet)] ring-1 ring-[var(--line)] transition-none"
              style={{
                width: dragGhost.width,
                height: dragGhost.height,
                transform: `translate3d(${dragGhost.x - dragGhost.offsetX}px, ${dragGhost.y - dragGhost.offsetY}px, 0) scale(1.03)`,
                transformOrigin: "center",
                willChange: "transform",
              }}
            >
              {favorite(dragStop, true)}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

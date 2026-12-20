"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from "react";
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
  const [dragId, setDragId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const favoritesRef = useRef(favorites);
  favoritesRef.current = favorites;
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

  useEffect(() => {
    if (!expanded) return;
    const onMove = (event: PointerEvent) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== event.pointerId) return;
      const dx = event.clientX - d.startX;
      const dy = event.clientY - d.startY;
      if (!d.active) {
        if (Math.hypot(dx, dy) < 8) return;
        d.active = true;
        setDragId(d.id);
        suppressClickRef.current = true;
      }
      if (event.cancelable) event.preventDefault();

      const items = [
        ...(listRef.current?.querySelectorAll<HTMLElement>("[data-favorite-id]") ?? []),
      ];
      if (items.length === 0) return;
      let target = -1;
      let best = Infinity;
      for (let index = 0; index < items.length; index += 1) {
        const rect = items[index].getBoundingClientRect();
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
      setDragId(null);
      if (!d.active) return;
      const next =
        event.type === "pointercancel"
          ? storage.setFavorites(d.original)
          : storage.setFavorites(d.order);
      setFavorites(next);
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
    const order = favoritesRef.current.slice();
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
      order,
      original: order,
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

  // Aufgeklappt: dieselben Kugeln mit Label rechts, umbrechend und per
  // Ziehen umsortierbar.
  return (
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
            data-favorite-id={stop.id}
            data-dragging={dragId === stop.id ? "true" : undefined}
            onPointerDown={(event) => startDrag(event, stop.id)}
            className={cn(
              "min-w-0 touch-none select-none cursor-grab transition-[transform,opacity] duration-[var(--motion-fast)] ease-[var(--ease-out)] active:cursor-grabbing",
              dragId === stop.id && "relative z-10 scale-[1.03] opacity-80",
            )}
          >
            {favorite(stop, true)}
          </div>
        ))}
      </div>
    </div>
  );
}

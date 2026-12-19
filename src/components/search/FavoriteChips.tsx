"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type MouseEvent as ReactMouseEvent } from "react";
import { useT } from "@/i18n/provider";
import type { Stop } from "@/domain/stop";
import { storage } from "@/lib/storage";
import { Chip } from "./ChipRow";
import { Icon } from "@/components/ui/Icon";
import { stopIcon } from "@/components/ui/stopIcon";
import { cn } from "@/lib/cn";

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
 * Favoriten als Pills auf der Suchkarte — gleiche Zeile und Bedienung wie
 * „Zuletzt gesucht". Alles lokal: kein Konto, keine Synchronisierung.
 *
 * Aufgeklappt stehen die Pillen kompakt umbrechend (ein bis zwei je Zeile,
 * je nach Platz) und lassen sich per Ziehen umsortieren; die neue Reihenfolge
 * landet in `fahrplan:favorites` und bestimmt auch die Plaetze im Ring.
 */
let favoritesCache: Stop[] | null = null;

export function FavoriteChips({ onPick }: { onPick: (stop: Stop) => void }) {
  const t = useT();
  const [favorites, setFavorites] = useState<Stop[]>(() => favoritesCache ?? []);
  const [expanded, setExpanded] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const favoritesRef = useRef(favorites);
  favoritesRef.current = favorites;
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  useEffect(() => {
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

  const pill = (stop: Stop, dense = false) => (
    <Chip
      dense={dense}
      icon={<Icon name={stopIcon(stop)} size={13} className="shrink-0" />}
      label={stop.name}
      title={stop.name}
      onPick={() => onPick(stop)}
      removeLabel={t("search.favoritesRemove", { name: stop.name })}
      onRemove={() => setFavorites(storage.toggleFavorite(stop))}
    />
  );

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

  // Zugeklappt: alle Favoriten als Pills mit vollem Text in EINER scrollbaren
  // Zeile. Der „…"-Button ist Teil der Kette und taucht erst am Ende auf; ein
  // Klick klappt die ganze Liste umbrechend auf.
  if (!expanded) {
    return (
      <div className="mt-3">
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{t("search.favorites")}</p>
        <div className="flex items-center gap-1.5">
          <ul className="fav-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            {favorites.map((stop) => (
              <li key={stop.id} className="shrink-0">
                {pill(stop)}
              </li>
            ))}
            {favorites.length > 3 && (
              <li className="shrink-0">
                <button
                  type="button"
                  aria-label={t("search.favoritesShowAll", { count: favorites.length })}
                  aria-expanded={false}
                  onClick={() => setExpanded(true)}
                  className="inline-flex h-[30px] items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)] px-2.5 text-xs leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
                >
                  …
                </button>
              </li>
            )}
          </ul>
        </div>
      </div>
    );
  }

  // Aufgeklappt: kompakte Pillen, umbrechend (ein bis zwei je Zeile) und
  // per Ziehen umsortierbar.
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{t("search.favorites")}</p>
      <div
        ref={listRef}
        className="flex flex-wrap items-start gap-1.5"
        onClickCapture={stopClickAfterDrag}
      >
        {favorites.map((stop) => (
          <div
            key={stop.id}
            data-favorite-id={stop.id}
            data-dragging={dragId === stop.id ? "true" : undefined}
            onPointerDown={(event) => startDrag(event, stop.id)}
            className={cn(
              "min-w-0 max-w-full touch-none select-none cursor-grab transition-[transform,opacity] duration-[var(--motion-fast)] ease-[var(--ease-out)] active:cursor-grabbing",
              dragId === stop.id && "relative z-10 scale-[1.03] opacity-80",
            )}
          >
            {pill(stop, true)}
          </div>
        ))}
      </div>
    </div>
  );
}

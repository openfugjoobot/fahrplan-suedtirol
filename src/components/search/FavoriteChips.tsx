"use client";

import { useEffect, useState } from "react";
import type { Stop } from "@/domain/stop";
import { storage } from "@/lib/storage";

/**
 * Favoriten als Zeilen im Suchfeld-Popover und als Chips auf der Suchkarte.
 * Alles lokal: kein Konto, keine Synchronisierung (Spec, Entscheidung von V1).
 */
export function FavoriteChips({ onPick }: { onPick: (stop: Stop) => void }) {
  const [favorites, setFavorites] = useState<Stop[]>([]);

  // Erst nach dem Mounten lesen und bei Fenster-Fokus auffrischen:
  // der Stern im Autocomplete schreibt direkt in den Speicher.
  useEffect(() => {
    const sync = () => setFavorites(storage.favorites());
    sync();
    window.addEventListener("focus", sync);
    const interval = window.setInterval(sync, 1500);
    return () => {
      window.removeEventListener("focus", sync);
      window.clearInterval(interval);
    };
  }, []);

  if (favorites.length === 0) return null;

  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Favoriten</p>
      <div className="flex flex-wrap gap-1.5">
        {favorites.slice(0, 6).map((stop) => (
          <span key={stop.id} className="inline-flex items-center">
            <button
              type="button"
              onClick={() => onPick(stop)}
              className="h-8 rounded-l-[var(--radius-pill)] border border-r-0 border-[var(--line)] pl-2.5 pr-1.5 text-[12px] text-[var(--ink)] hover:bg-[var(--brand-soft)]"
            >
              {stop.name}
            </button>
            <button
              type="button"
              aria-label={`${stop.name} aus Favoriten entfernen`}
              onClick={() => setFavorites(storage.toggleFavorite(stop))}
              className="grid h-8 w-7 place-items-center rounded-r-[var(--radius-pill)] border border-[var(--line)] text-[12px] text-[var(--ink-muted)] hover:bg-[var(--canvas)]"
            >
              ×
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

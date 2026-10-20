"use client";

import { useEffect, useState } from "react";
import type { Stop } from "@/domain/stop";
import { storage } from "@/lib/storage";
import { Chip } from "./ChipRow";
import { Icon } from "@/components/ui/Icon";
import { motIcon, motKind } from "@/components/ui/mot";

/**
 * Favoriten als Pills auf der Suchkarte — gleiche Zeile und Bedienung wie
 * „Zuletzt gesucht". Alles lokal: kein Konto, keine Synchronisierung.
 */
export function FavoriteChips({ onPick }: { onPick: (stop: Stop) => void }) {
  const [favorites, setFavorites] = useState<Stop[]>([]);
  const [expanded, setExpanded] = useState(false);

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

  // Zugeklappt: alle Favoriten in EINER Zeile, horizontal scrollbar.
  // Ab dem vierten steht am Zeilenende der „…"-Button, der alles aufklappt.
  if (!expanded) {
    return (
      <div className="mt-3">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Favoriten</p>
        <div className="flex items-center gap-1.5">
          {/* Scrollbar erst beim Scrollen/Überfahren zeigen, nicht dauerhaft
              (WebKit/Chrome über ::-webkit-scrollbar, Firefox über scrollbar-width). */}
          <ul className="fav-scroll flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5">
            {favorites.map((stop) => (
              <li key={stop.id} className="shrink-0">
                <Chip
                  icon={<Icon name={motIcon(motKind(stop.modes))} size={13} className="shrink-0" />}
                  label={stop.name}
                  title={stop.name}
                  onPick={() => onPick(stop)}
                  removeLabel={`${stop.name} aus Favoriten entfernen`}
                  onRemove={() => setFavorites(storage.toggleFavorite(stop))}
                />
              </li>
            ))}
          </ul>
          {favorites.length > 3 && (
            <button
              type="button"
              aria-label={`alle ${favorites.length} Favoriten anzeigen`}
              aria-expanded={false}
              onClick={() => setExpanded(true)}
              className="inline-flex h-[30px] shrink-0 items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)] px-2.5 text-[12px] leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
            >
              …
            </button>
          )}
        </div>
      </div>
    );
  }

  // Aufgeklappt: dieselbe Zeile, nur ohne Deckel — bei Platzmangel weiterhin
  // alles nebeneinander und horizontal scrollbar, nicht jede Pill in einer Zeile.
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Favoriten</p>
      <ul className="fav-scroll flex gap-1.5 overflow-x-auto pb-0.5">
        {favorites.map((stop) => (
          <li key={stop.id} className="shrink-0">
            <Chip
              icon={<Icon name={motIcon(motKind(stop.modes))} size={13} className="shrink-0" />}
              label={stop.name}
              title={stop.name}
              onPick={() => onPick(stop)}
              removeLabel={`${stop.name} aus Favoriten entfernen`}
              onRemove={() => setFavorites(storage.toggleFavorite(stop))}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

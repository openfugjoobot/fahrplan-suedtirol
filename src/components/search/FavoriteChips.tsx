"use client";

import { useEffect, useState } from "react";
import type { Stop } from "@/domain/stop";
import { storage } from "@/lib/storage";
import { Chip, ChipRow } from "./ChipRow";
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

  // Zugeklappt: drei Favoriten in einer eigenen, senkrecht scrollbaren Liste.
  // Ab dem vierten steht darunter der „…"-Button, der alles aufklappt.
  if (!expanded) {
    return (
      <div className="mt-3">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Favoriten</p>
        <div className="max-h-[102px] overflow-y-auto overscroll-contain pr-1">
          <ul className="flex flex-col gap-1.5">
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
        {favorites.length > 3 && (
          <button
            type="button"
            aria-label={`alle ${favorites.length} Favoriten anzeigen`}
            aria-expanded={false}
            onClick={() => setExpanded(true)}
            className="mt-1.5 inline-flex h-[26px] items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)] px-2.5 text-[12px] leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
          >
            …
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Favoriten</p>
      <ChipRow
        limit={4}
        expanded={expanded}
        onExpand={() => setExpanded(true)}
        expandLabel={`alle ${favorites.length} Favoriten anzeigen`}
        items={favorites.map((stop) => (
          <Chip
            key={stop.id}
            icon={<Icon name={motIcon(motKind(stop.modes))} size={13} className="shrink-0" />}
            label={stop.name}
            title={stop.name}
            onPick={() => onPick(stop)}
            removeLabel={`${stop.name} aus Favoriten entfernen`}
            onRemove={() => setFavorites(storage.toggleFavorite(stop))}
          />
        ))}
      />
    </div>
  );
}

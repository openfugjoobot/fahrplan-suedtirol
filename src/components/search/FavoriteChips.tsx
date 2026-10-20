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

  const pill = (stop: (typeof favorites)[number], key: string) => (
    <Chip
      key={key}
      icon={<Icon name={motIcon(motKind(stop.modes))} size={13} className="shrink-0" />}
      label={stop.name}
      title={stop.name}
      onPick={() => onPick(stop)}
      removeLabel={`${stop.name} aus Favoriten entfernen`}
      onRemove={() => setFavorites(storage.toggleFavorite(stop))}
    />
  );

  // Zugeklappt: drei Pills in natürlicher Breite nebeneinander, Texte komplett.
  // Passt die Zeile nicht, wird sie horizontal scrollbar — der „…"-Button sitzt
  // fest am rechten Rand und klappt die volle Liste auf.
  if (!expanded) {
    const visible = favorites.slice(0, 3);
    return (
      <div className="mt-3">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Favoriten</p>
        <div className="flex items-center gap-1.5">
          <ul className="fav-scroll flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5">
            {visible.map((stop) => (
              <li key={stop.id} className="shrink-0">
                {pill(stop, stop.id)}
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

  // Aufgeklappt: alles wie Fließtext hintereinander, umbrechend in mehrere Zeilen.
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Favoriten</p>
      <div className="flex flex-wrap items-start gap-1.5">
        {favorites.map((stop) => (
          <div key={stop.id} className="min-w-0 max-w-full">
            {pill(stop, stop.id)}
          </div>
        ))}
      </div>
    </div>
  );
}

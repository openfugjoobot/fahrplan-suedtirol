"use client";

import { useEffect, useState } from "react";
import type { Stop } from "@/domain/stop";
import { storage } from "@/lib/storage";
import { Icon } from "@/components/ui/Icon";
import { motIcon, motKind } from "@/components/ui/mot";
import { Chip, ChipRow } from "./ChipRow";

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

  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Favoriten</p>
      <ChipRow
        count={favorites.length}
        expanded={expanded}
        onExpand={() => setExpanded(true)}
        expandLabel={`alle ${favorites.length} Favoriten anzeigen`}
      >
        {favorites.map((stop) => (
          <Chip
            key={stop.id}
            muted={false}
            icon={<Icon name={motIcon(motKind(stop.modes))} size={13} className="shrink-0" />}
            label={stop.name}
            title={stop.name}
            onPick={() => onPick(stop)}
            removeLabel={`${stop.name} aus Favoriten entfernen`}
            onRemove={() => setFavorites(storage.toggleFavorite(stop))}
          />
        ))}
      </ChipRow>
    </div>
  );
}

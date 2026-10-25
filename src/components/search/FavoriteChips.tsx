"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n/provider";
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

  const t = useT();  const [favorites, setFavorites] = useState<Stop[]>([]);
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
      removeLabel={t("search.favoritesRemove", { name: stop.name })}
      onRemove={() => setFavorites(storage.toggleFavorite(stop))}
    />
  );

  // Zugeklappt: alle Favoriten als Pills mit vollem Text in EINER scrollbaren
  // Zeile. Der „…"-Button ist Teil der Kette und taucht erst am Ende auf; ein
  // Klick klappt die ganze Liste umbrechend auf.
  if (!expanded) {
    return (
      <div className="mt-3">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{t("search.favorites")}</p>
        <div className="flex items-center gap-1.5">
          <ul className="fav-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
            {favorites.map((stop) => (
              <li key={stop.id} className="shrink-0">
                {pill(stop, stop.id)}
              </li>
            ))}
            {favorites.length > 3 && (
              <li className="shrink-0">
                <button
                  type="button"
                  aria-label={t("search.favoritesShowAll", { count: favorites.length })}
                  aria-expanded={false}
                  onClick={() => setExpanded(true)}
                  className="inline-flex h-[30px] items-center rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--canvas)] px-2.5 text-[12px] leading-none text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]"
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

  // Aufgeklappt: alles wie Fließtext hintereinander, umbrechend in mehrere Zeilen.
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{t("search.favorites")}</p>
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

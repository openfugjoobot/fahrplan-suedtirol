"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/ui/Icon";

export type Tab = "verbindung" | "meldungen";

/**
 * Eine Suchansicht für beides: Start allein zeigt Abfahrten, Start + Ziel
 * zeigt Verbindungen. Der alte Abfahrten-Tab ist deshalb entfallen.
 */
const NAV: Array<{ id: Tab; label: string; icon: IconName }> = [
  { id: "verbindung", label: "Suche", icon: "route" },
  { id: "meldungen", label: "Meldungen", icon: "megaphone" },
];

interface AppShellProps {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  /** The map fills the stage; panels float above it. */
  map: React.ReactNode;
  children: React.ReactNode;
}

/** Marke und Navigation. Kein eigener Farbwert: alles läuft über Tokens. */
export function TopBar({ tab, onTabChange, menuOpen, setMenuOpen }: {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
}) {
  return (
    <header className="relative z-30 flex h-[var(--bar-height-mobile)] items-center border-b border-[var(--line)] bg-[var(--surface)]/92 backdrop-blur md:h-[var(--bar-height)]">
      <button
        type="button"
        aria-label="Menü"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen(true)}
        className="flex h-full w-14 items-center justify-center text-[var(--brand)] md:hidden"
      >
        <Icon name="menu" size={22} />
      </button>

      <Link
        href="/"
        data-testid="brand"
        onClick={() => onTabChange("verbindung")}
        /*
          Mobil: Logo direkt am Menü (8 px statt 16 px Außenabstand). Das
          Burgermenü ist 56 px breit und bringt selbst Luft mit; zwei
          zusätzliche Innenabstände wirken dort wie eine Lücke.
        */
        className="flex items-center gap-2 pl-2 pr-4 md:gap-2.5 md:pl-6"
      >
        <span className="size-7 rounded-[var(--radius-badge)] bg-[var(--brand)]" aria-hidden="true" />
        <span className="font-[family-name:var(--font-display)] text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
          fahrplan<span className="text-[var(--brand)]">·</span>südtirol
        </span>
      </Link>

      <nav aria-label="Hauptmenü" className="hidden h-full flex-1 items-center justify-end gap-1 pr-6 md:flex">
        {NAV.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-current={entry.id === tab ? "page" : undefined}
            onClick={() => onTabChange(entry.id)}
            className={cn(
              "flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-[14px] text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]",
              entry.id === tab && "bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]",
            )}
          >
            <Icon name={entry.icon} size={16} />
            {entry.label}
          </button>
        ))}
      </nav>
    </header>
  );
}

/** Karte ist die Bühne: sie füllt den Bildschirm, Flächen schweben darüber. */
export function AppShell({ tab, onTabChange, map, children }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<Tab>).detail;
      if (detail) onTabChange(detail);
    };
    // „Abfahrten öffnen" heißt jetzt: Suchansicht, dort nur Start wählen.
    const openDepartures = () => onTabChange("verbindung");
    document.addEventListener("sta:open-departures", openDepartures);
    document.addEventListener("sta:set-tab", handler);
    return () => {
      document.removeEventListener("sta:open-departures", openDepartures);
      document.removeEventListener("sta:set-tab", handler);
    };
  }, [onTabChange]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  return (
    <div className="fixed inset-0 flex flex-col bg-[var(--canvas)]">
      <TopBar tab={tab} onTabChange={onTabChange} menuOpen={menuOpen} setMenuOpen={setMenuOpen} />

      <main className="relative flex-1 overflow-hidden">
        <div className="absolute inset-0 z-0">{map}</div>
        {/*
          Der Inhalt liegt über der Karte und ist standardmäßig klickdurchlässig.
          Nur echte Flächen (`[data-map-overlay]`) fangen Klicks ab — sonst
          deckt die Overlay-Ebene die ganze Karte ab und Leaflet bekommt nichts
          mehr: die Karte lässt sich dann weder ziehen noch antippen.
        */}
        <div className="pointer-events-none absolute inset-0 z-10 [&_[data-map-overlay]]:pointer-events-auto">
          {children}
        </div>
      </main>

      {menuOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/35" onClick={() => setMenuOpen(false)}>
          <nav
            aria-label="Hauptmenü mobil"
            className="flex h-full w-[300px] max-w-[85vw] flex-col bg-[var(--surface)] pt-2 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Menü schließen"
              onClick={() => setMenuOpen(false)}
              className="self-end px-4 py-2 text-[var(--ink-muted)]"
            >
              <Icon name="x" size={22} />
            </button>
            {NAV.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-current={entry.id === tab ? "page" : undefined}
                onClick={() => {
                  onTabChange(entry.id);
                  setMenuOpen(false);
                }}
                className={cn(
                  "flex items-center gap-3 border-b border-[var(--line)] px-4 py-3.5 text-left text-[17px] text-[var(--ink)]",
                  entry.id === tab && "font-semibold text-[var(--brand-strong)]",
                )}
              >
                <Icon name={entry.icon} size={19} />
                {entry.label}
              </button>
            ))}
          </nav>
        </div>
      )}
    </div>
  );
}

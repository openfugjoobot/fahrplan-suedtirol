"use client";

import Link from "next/link";
import { cn } from "@/lib/cn";
import { Icon } from "@/components/ui/Icon";

interface AppShellProps {
  /** Meldungen liegen als Sheet über der Suchansicht. */
  messagesOpen: boolean;
  onMessagesToggle: () => void;
  /** The map fills the stage; panels float above it. */
  map: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Marke und ein einziger Eintrag rechts: die Meldungen. Früher hing hier ein
 * Burgermenü mit Schublade und zwei Tabs („Suche", „Meldungen") — die Suche ist
 * aber die Grundansicht, und ohne Tab braucht sie keinen Eintrag. Kein eigener
 * Farbwert: alles läuft über Tokens.
 */
export function TopBar({ messagesOpen, onMessagesToggle }: { messagesOpen: boolean; onMessagesToggle: () => void }) {
  return (
    <header className="relative z-30 flex h-[var(--bar-height-mobile)] items-center border-b border-[var(--line)] bg-[var(--surface)]/92 backdrop-blur md:h-[var(--bar-height)]">
      <Link href="/" data-testid="brand" className="flex items-center gap-2 pl-4 pr-4 md:gap-2.5 md:pl-6">
        <span className="size-7 rounded-[var(--radius-badge)] bg-[var(--brand)]" aria-hidden="true" />
        <span className="font-[family-name:var(--font-display)] text-[20px] font-bold tracking-[-0.02em] text-[var(--ink)]">
          fahrplan<span className="text-[var(--brand)]">·</span>südtirol
        </span>
      </Link>

      <div className="ml-auto flex items-center pr-3 md:pr-6">
        <button
          type="button"
          aria-expanded={messagesOpen}
          onClick={onMessagesToggle}
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-[14px] text-[var(--ink-muted)] hover:bg-[var(--brand-soft)]",
            messagesOpen && "bg-[var(--brand-soft)] font-semibold text-[var(--brand-strong)]",
          )}
        >
          <Icon name="megaphone" size={16} />
          Meldungen
        </button>
      </div>
    </header>
  );
}

/** Karte ist die Bühne: sie füllt den Bildschirm, Flächen schweben darüber. */
export function AppShell({ messagesOpen, onMessagesToggle, map, children }: AppShellProps) {
  return (
    <div className="fixed inset-0 flex flex-col bg-[var(--canvas)]">
      <TopBar messagesOpen={messagesOpen} onMessagesToggle={onMessagesToggle} />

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
    </div>
  );
}

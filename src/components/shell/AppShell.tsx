"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";

export type Tab = "verbindung" | "abfahrten" | "meldungen";

const NAV: Array<{ id: Tab; label: string }> = [
  { id: "verbindung", label: "Verbindungen" },
  { id: "abfahrten", label: "Abfahrten" },
  { id: "meldungen", label: "Meldungen" },
];

interface AppShellProps {
  tab: Tab;
  onTabChange: (tab: Tab) => void;
  children: React.ReactNode;
}

/** Bar heights and the shadow come straight from the shipped main.css. */
export function AppShell({ tab, onTabChange, children }: AppShellProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<Tab>).detail;
      if (detail) onTabChange(detail);
    };
    document.addEventListener("sta:open-departures", () => onTabChange("abfahrten"));
    document.addEventListener("sta:set-tab", handler);
    return () => {
      document.removeEventListener("sta:open-departures", () => onTabChange("abfahrten"));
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
    <div className="flex min-h-dvh flex-col bg-[var(--color-surface-alt)]">
      <header className="relative z-30 flex h-[var(--bar-height-mobile)] items-center bg-white shadow-[var(--shadow-bar)] md:h-[var(--bar-height)]">
        <button
          type="button"
          aria-label="Menü"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
          className="flex h-full w-14 flex-col items-center justify-center gap-1.5 md:hidden"
        >
          <span className="h-0.5 w-5 rounded bg-[var(--color-brand)]" />
          <span className="h-0.5 w-5 rounded bg-[var(--color-brand)]" />
          <span className="h-0.5 w-5 rounded bg-[var(--color-brand)]" />
        </button>

        <Link href="/" className="flex items-center gap-2.5 px-4 md:pl-8" onClick={() => onTabChange("verbindung")}>
          <span className="grid size-8 place-items-center rounded-md bg-[var(--color-brand)] text-lg font-extrabold text-white md:size-9">M</span>
          <span className="text-[15px] font-bold text-[var(--color-brand)] md:text-[17px]">südtirolmobil</span>
        </Link>

        <nav aria-label="Hauptmenü" className="hidden h-full flex-1 items-center md:flex">
          {NAV.map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-current={entry.id === tab ? "page" : undefined}
              onClick={() => onTabChange(entry.id)}
              className={cn(
                "flex h-full items-center px-4 text-lg font-light text-[#000]",
                entry.id === tab && "font-bold text-[var(--color-brand)]",
              )}
            >
              {entry.label}
            </button>
          ))}
        </nav>
        <div className="md:hidden" />
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/35" onClick={() => setMenuOpen(false)}>
          <nav aria-label="Hauptmenü mobil" className="flex h-full w-[300px] max-w-[85vw] flex-col bg-white pt-2 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <button type="button" aria-label="Menü schließen" onClick={() => setMenuOpen(false)} className="self-end px-4 text-2xl leading-none">×</button>
            {NAV.map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => {
                  onTabChange(entry.id);
                  setMenuOpen(false);
                }}
                className={cn(
                  "border-b border-[#ececec] px-4 py-3.5 text-left text-lg font-light text-black",
                  entry.id === tab && "font-bold",
                )}
              >
                {entry.label}
              </button>
            ))}
          </nav>
        </div>
      )}

      <main className="relative flex-1">{children}</main>

      <footer className="flex h-[var(--bar-height)] items-center justify-center bg-white text-base font-light text-[#333] shadow-[var(--shadow-bar)]">
        <span className="px-4">südtirolmobil · Fahrplandaten der STA</span>
      </footer>
    </div>
  );
}

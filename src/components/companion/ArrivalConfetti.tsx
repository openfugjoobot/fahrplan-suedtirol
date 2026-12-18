"use client";

import type { CSSProperties } from "react";

/*
  Kleines Konfetti, wenn die letzte Etappe am Ziel ankommt (Wunsch 18.12.).
  Bewusst wenige, kurze Stuecke im Kopfbereich der Ansicht — kein Feuerwerk
  ueber dem ganzen Bildschirm. Farben kommen aus den Tokens, damit hell und
  dunkel zusammenpassen; die Streuung ist fest (kein Math.random im Render,
  sonst springt sie bei jedem Neuzeichnen).
*/
const PIECES = [
  { left: 8, delay: 0, duration: 1500, drift: 14, spin: 420, color: "--brand" },
  { left: 16, delay: 120, duration: 1700, drift: -18, spin: 560, color: "--ok" },
  { left: 24, delay: 60, duration: 1350, drift: 22, spin: 380, color: "--delay" },
  { left: 32, delay: 220, duration: 1600, drift: -10, spin: 620, color: "--brand" },
  { left: 40, delay: 40, duration: 1450, drift: 16, spin: 460, color: "--brand-strong" },
  { left: 47, delay: 300, duration: 1750, drift: -24, spin: 520, color: "--ok" },
  { left: 55, delay: 90, duration: 1550, drift: 20, spin: 400, color: "--delay" },
  { left: 62, delay: 260, duration: 1400, drift: -14, spin: 580, color: "--brand" },
  { left: 70, delay: 150, duration: 1650, drift: 18, spin: 480, color: "--ink-muted" },
  { left: 78, delay: 30, duration: 1500, drift: -22, spin: 540, color: "--brand-strong" },
  { left: 84, delay: 200, duration: 1700, drift: 12, spin: 440, color: "--ok" },
  { left: 90, delay: 110, duration: 1450, drift: -16, spin: 600, color: "--delay" },
] as const;

export function ArrivalConfetti() {
  return (
    <div
      data-testid="companion-confetti"
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 z-20 h-28 overflow-hidden"
    >
      {PIECES.map((piece, index) => (
        <span
          key={index}
          className="fp-confetti-piece"
          style={
            {
              left: `${piece.left}%`,
              animationDelay: `${piece.delay}ms`,
              animationDuration: `${piece.duration}ms`,
              background: `var(${piece.color})`,
              "--fp-drift": `${piece.drift}px`,
              "--fp-spin": `${piece.spin}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

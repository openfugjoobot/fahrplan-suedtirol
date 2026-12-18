"use client";

import type { CSSProperties } from "react";

/*
  Konfetti, wenn die letzte Etappe am Ziel ankommt (Wunsch 18.12.): viele
  kleine Stuecke ueber den ganzen Bildschirm. Farben kommen aus den Tokens,
  damit hell und dunkel zusammenpassen. Die Streuung ist fest gerechnet
  (kein Math.random im Render, sonst springt sie bei jedem Neuzeichnen) und
  deckt Breite, Groesse, Form, Fallzeit und Drehung ab.
*/
const COLORS = ["--brand", "--ok", "--delay", "--brand-strong", "--ink-muted"] as const;

/** Deterministische 0..1-Streuung aus einem Index (gleiche Werte je Aufruf). */
function streuung(wert: number): number {
  const x = Math.sin(wert * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const PIECES = Array.from({ length: 80 }, (_, index) => {
  const r = (schritt: number) => streuung(index * 7 + schritt);
  return {
    left: 1 + r(1) * 98,
    delay: Math.round(r(2) * 700),
    duration: Math.round(2000 + r(3) * 1600),
    drift: Math.round(-60 + r(4) * 120),
    spin: Math.round(360 + r(5) * 720),
    width: 5 + Math.round(r(6) * 4),
    height: r(7) > 0.55 ? 9 + Math.round(r(7) * 4) : 5 + Math.round(r(7) * 3),
    round: r(8) > 0.75,
    color: COLORS[Math.floor(r(9) * COLORS.length) % COLORS.length],
  };
});

export function ArrivalConfetti() {
  return (
    <div
      data-testid="companion-confetti"
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {PIECES.map((piece, index) => (
        <span
          key={index}
          className="fp-confetti-piece"
          style={
            {
              left: `${piece.left}%`,
              width: `${piece.width}px`,
              height: `${piece.height}px`,
              borderRadius: piece.round ? "999px" : "2px",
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

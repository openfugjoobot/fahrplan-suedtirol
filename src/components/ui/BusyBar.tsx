/**
 * Schwebende Statuspille während einer laufenden Suche.
 *
 * Bewusst ruhig: kein Spinner-Rädchen, das bei jedem Tastendruck neu anläuft,
 * sondern ein wandernder Lichtstreifen — er zeigt „es passiert etwas“, ohne
 * den Blick auf die Suchmaske zu ziehen.
 */
export function BusyBar({ label = "Verbindungen werden gesucht…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute right-4 top-5 z-30 overflow-hidden rounded-[var(--radius-pill)] border border-[var(--line)] bg-[var(--surface)] px-4 py-2 shadow-[var(--shadow-panel)]"
    >
      <span className="flex items-center gap-2.5">
        <span aria-hidden className="relative flex size-2">
          <span className="absolute inset-0 rounded-full bg-[var(--brand)] opacity-30 fp-now-dot" />
          <span className="relative size-2 rounded-full bg-[var(--brand)]" />
        </span>
        <span className="text-[13px] font-medium text-[var(--ink)]">{label}</span>
      </span>
      {/* Lichtstreifen am unteren Rand: Fortschritt ohne Lüge (keine Prozent). */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-[linear-gradient(90deg,transparent,var(--brand),transparent)] bg-[length:45%_100%] bg-no-repeat fp-busy-sweep"
      />
    </div>
  );
}

/**
 * Ladeplatzhalter für Verbindungen.
 *
 * Vorher: eine Textzeile „Verbindungen werden gesucht“. Ein Platzhalter mit
 * derselben Geometrie wie die echte Zeile ist ehrlicher — man sieht schon,
 * wie viele Treffer kommen und wo sie stehen, und die Liste springt beim
 * Eintreffen nicht.
 */
export function ConnectionSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-live="polite" aria-label="Verbindungen werden gesucht" className="px-3 py-2">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 px-1 py-3">
          <div className="space-y-1.5">
            <div className="fp-skeleton h-5 w-12" />
            <div className="fp-skeleton h-3 w-9" />
          </div>
          <div className="space-y-2">
            <div className="flex gap-1.5">
              <div className="fp-skeleton h-6 w-12 rounded-[var(--radius-badge)]" />
              <div className="fp-skeleton h-6 w-10 rounded-[var(--radius-badge)]" />
            </div>
            <div className="fp-skeleton h-3 w-28" />
          </div>
          <div className="space-y-1.5">
            <div className="fp-skeleton ml-auto h-5 w-12" />
            <div className="fp-skeleton ml-auto h-3 w-9" />
          </div>
        </div>
      ))}
    </div>
  );
}

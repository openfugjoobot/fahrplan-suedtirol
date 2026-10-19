export function BusyBar({ label = "Verbindungen werden gesucht…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute right-4 top-5 z-30 flex items-center gap-3 rounded-full bg-white px-5 py-2 shadow-[var(--shadow-panel)]"
    >
      <span className="size-3.5 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-brand)]" />
      <span className="text-sm text-[var(--color-text-strong)]">{label}</span>
    </div>
  );
}

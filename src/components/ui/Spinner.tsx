import { cn } from "@/lib/cn";

/**
 * Lade-Kreisel für eine Fläche, die noch keinen Inhalt hat.
 *
 * Gab es schon einmal, direkt am Aufrufer (`TimetableApp`, Platzhalter der
 * Karte). Hier, damit der nächste nicht seine eigene Farbe und Größe erfindet.
 *
 * Dekorativ (`aria-hidden`): der Kreisel sagt nichts, was der Text daneben
 * nicht sagt — die Karte erscheint, sobald sie da ist. Wer eine Fläche mit
 * Text beschreiben will, nimmt `ListLoading` (Balken) oder `StatePanel`.
 *
 * Nicht dasselbe wie ein pulsierendes Symbol AN einem Knopf (Ortung läuft,
 * Auswertung frisch): das ist Rückmeldung zu einer Aktion, keine leere Fläche.
 */
export function Spinner({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "size-8 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--brand)]",
        className,
      )}
    />
  );
}

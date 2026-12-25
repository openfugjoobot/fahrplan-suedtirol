import { cn } from "@/lib/cn";

/**
 * Routenlinie mit drei pulsierenden Punkten — das Ladezeichen der Karte.
 *
 * Herkunft: die Linie stand zuerst als Platzhalter der Kartenvorschau auf der
 * Landing Page. Seit dem 25.12. zeigt die Auskunft denselben Platzhalter,
 * deshalb liegt das Motiv hier und nicht mehr in `landing.css`.
 *
 * Dekorativ (`aria-hidden`): gesagt wird der Zustand vom Text daneben
 * („Karte lädt …"), nicht von der Animation.
 */
export function RouteMotif({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("route-motif", className)}>
      <span className="route-motif__line" />
      <span className="route-motif__dot" style={{ left: "0%" }} />
      <span className="route-motif__dot" style={{ left: "50%" }} />
      <span className="route-motif__dot" style={{ left: "100%" }} />
    </span>
  );
}

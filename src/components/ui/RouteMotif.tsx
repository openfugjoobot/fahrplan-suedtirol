import { cn } from "@/lib/cn";

/**
 * Routenlinie mit drei pulsierenden Punkten — das Ladezeichen der
 * Kartenvorschau auf der Landing Page.
 *
 * Die Auskunft selbst zeigt keinen Platzhalter mehr: dort baut sich die Karte
 * sichtbar auf. Das Motiv bleibt fuer die Vorschau, deren Flaeche sonst leer
 * stehen bliebe, und liegt deshalb hier statt in `landing.css`.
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

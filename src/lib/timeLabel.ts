import type { Punctuality } from "@/domain/punctuality";

/**
 * Wie eine Uhrzeit in Liste, Detail und Abfahrten dargestellt wird.
 *
 * Regeln (überall gleich):
 * - Echtzeit vorhanden, abweichend  -> groß die Echtzeit, klein Planzeit + Verspätung
 * - Echtzeit vorhanden, pünktlich   -> groß die Echtzeit, klein „pünktlich"
 * - keine Echtzeit                  -> nur einmal die Planzeit (groß), keine zweite Zeile
 */
export function timeDisplay(
  realtime: string | null | undefined,
  planned: string | null | undefined,
  punctuality: Punctuality,
): { main: string; sub: "punctual" | "delay" | "none"; delayMin: number } {
  const hasRealtime = Boolean(realtime);
  if (!hasRealtime) {
    return { main: planned ?? "–", sub: "none", delayMin: 0 };
  }
  if (punctuality.kind === "known" && punctuality.delayMin > 0) {
    return { main: realtime as string, sub: "delay", delayMin: punctuality.delayMin };
  }
  return { main: realtime as string, sub: "punctual", delayMin: 0 };
}

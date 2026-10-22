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
  /*
    Maßgeblich ist `punctuality.kind`: „known“ heißt, EFA hat eine echte
    Prognose (monitored). Ohne Prognose steht unten die Planzeit — auch dann,
    wenn EFA eine Pseudo-Echtzeit mitschickt, die der Planzeit gleicht.
  */
  if (punctuality.kind !== "known") {
    return { main: realtime ?? planned ?? "–", sub: "none", delayMin: 0 };
  }
  if (punctuality.delayMin !== 0) {
    return {
      main: realtime ?? planned ?? "–",
      sub: "delay",
      delayMin: punctuality.delayMin,
    };
  }
  return { main: realtime ?? planned ?? "–", sub: "punctual", delayMin: 0 };
}

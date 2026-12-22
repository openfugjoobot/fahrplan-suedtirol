import type { Punctuality } from "@/domain/punctuality";
import { localNow } from "./zone";

/**
 * Minuten bis zu einer Uhrzeit, in der Zeitzone des Fahrplans.
 *
 * Warum nicht `departure.countdownMin` aus EFA: Der Wert zählt zur PLANZEIT.
 * Bei einer Verspätung stand deshalb „3 min" neben „20:36 +50" — zwei Zahlen,
 * die sich widersprechen (gemessen 07.12.). Hier zählt die erwartete Zeit
 * (`realtime ?? planned`); eine Fahrt mit +50 ist eben 51 Minuten weg.
 *
 * `null`, wenn die Zeit unlesbar ist.
 */
export function minutesUntil(time: string | null | undefined, jetzt: string = localNow().time): number | null {
  if (!time) return null;
  const treffer = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!treffer) return null;
  const ziel = Number(treffer[1]) * 60 + Number(treffer[2]);
  const jetztTeile = jetzt.split(":");
  const jetztH = Number(jetztTeile[0]);
  const jetztM = Number(jetztTeile[1]);
  if (!Number.isFinite(jetztH) || !Number.isFinite(jetztM)) return null;
  let differenz = ziel - (jetztH * 60 + jetztM);
  // Kurz nach Mitternacht liegt „00:05" hinter „23:50" — dann ist es morgen.
  if (differenz < -12 * 60) differenz += 24 * 60;
  return differenz;
}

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

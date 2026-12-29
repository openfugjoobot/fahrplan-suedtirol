/**
 * `pmtiles://` für MapLibre anmelden.
 *
 * MapLibre kann das Schema nicht selbst: die Bibliothek `pmtiles` holt die
 * Kacheln per HTTP-Range aus dem Archiv und reicht sie als MVT weiter. Die
 * Anmeldung ist global und muss **einmal** passieren, bevor der erste Stil
 * gebaut wird — ein zweiter Aufruf ersetzt den Handler und verwirft die
 * Zwischenspeicher der bereits offenen Karte.
 *
 * Drei Stellen bauen eine Karte (Auskunft, Landing Page, Stil-Vorschau),
 * deshalb steht die Registrierung hier und nicht in einer davon.
 */
import { addProtocol } from "maplibre-gl";
import { Protocol } from "pmtiles";

let registriert = false;

export function registerMapProtocol(): void {
  if (registriert) return;
  registriert = true;
  /*
    `metadata: false` (Standard): die Attribution steht als Konstante im Stil.
    Mit `metadata: true` käme pro Karte eine zusätzliche Anfrage auf das
    JSON-Feld im Archiv, nur um dieselbe Zeile zu erzeugen.
  */
  addProtocol("pmtiles", new Protocol().tile);
}

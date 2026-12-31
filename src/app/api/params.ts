import { z } from "zod";

/*
  Grenzen für Werte, die aus der URL kommen.

  Jeder dieser Werte landet in einem Cache-Schlüssel (`conn:…`, `dm:…`,
  `platforms:…`). Ohne Obergrenze ist der Schlüsselraum unbegrenzt: ein
  Aufrufer kann beliebig viele verschiedene Schlüssel erzeugen, und jeder
  kostet einen EFA-Aufruf und einen Eintrag im Cache. Die Grenzen sind großzügig
  gegenüber allem, was EFA selbst liefert — sie schneiden nur den Unsinn ab.
*/

/** EFA-Haltestellen-ID, z. B. "66000468" oder "it:22021:1391:0:7939". */
export const stopId = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[0-9A-Za-z:_.-]+$/, "ungueltige Haltestellen-ID");

/**
 * Ort in Start/Ziel/Umstieg ("Meran, Bahnhof") — oder die Kennung, die die
 * Haltestellensuche dafür liefert.
 *
 * Adressen und Straßen reisen als EFAs `stateless`-String, nicht als kurze
 * Haltestellen-ID, und der ist lang: „Reichsstraße 59“ in Branzoll kommt auf
 * 127 Zeichen, EFAs längste Straßennamen („Bolzano, Piazza Wilhelm Alexander
 * Loew-Cadonna - …“) auf über 300. Mit der früheren Grenze von 120 scheiterte
 * jede Adresse hier mit `400 from: Too big` — die Suche war damit unbenutzbar.
 * Getippte Namen sind kurz; die Grenze schützt nur den Schlüsselraum.
 */
export const searchPlace = z.string().min(1).max(400);

/** EFA-Fahrtkennung (`mode.diva.tripCode`), z. B. "de:22021:1-2-3". */
export const tripKey = z.string().min(1).max(256);

/** Linienbezeichnung, wie EFA sie schreibt. */
export const lineName = z.string().min(1).max(64);

/** Freitext der Haltestellensuche — bewusst ohne Zeichensatz-Grenze. */
export const searchText = z.string().trim().min(1).max(120);

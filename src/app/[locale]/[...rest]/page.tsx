import { notFound } from "next/navigation";

/**
 * Auffangroute: alles unterhalb eines Sprachabschnitts, das keine eigene Route
 * hat, landet hier und ruft `notFound()`.
 *
 * Warum das nötig ist: Für unbekannte Adressen benutzt Next die OBERSTE
 * 404-Seite, und in diesem Aufbau liegt das Wurzel-Layout im Sprachabschnitt.
 * Ohne diese Datei lieferte die App deshalb eine nackte englische Standardseite
 * aus, statt der eigenen Seite aus `[locale]/not-found.tsx`. Mit dem Auffang
 * greift die nächste 404-Seite, also unsere, samt Sprachabschnitt und Layout.
 */
export default function CatchAll() {
  notFound();
}

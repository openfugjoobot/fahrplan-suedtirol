import { TimetableApp } from "@/components/TimetableApp";

/**
 * Deutsche Auskunft unter `/de/fahrplan`.
 *
 * Zwei Dinge muessen hier zusammenpassen, und beide sind an dieser Stelle
 * schon einmal kaputtgegangen (12.11.):
 *
 * 1. Die Seite muss STATISCH sein — keine `async`-Funktion, kein
 *    `await searchParams`. Als dynamische Seite streamt Next die Antwort, und
 *    dabei landete der `<link rel="manifest">` im `<body>` hinter einem
 *    React-Suspense-Template statt im `<head>`. Chrome liest Manifest-Links
 *    nur im `<head>`: auf `/de/fahrplan` meldete es `no-manifest` und bot
 *    „App installieren" nicht an — waehrend `/it/orari` und `/en/timetable`
 *    (statisch) einwandfrei installierbar waren.
 *
 * 2. Es gibt keinen Altpfad mehr. Frueher leitete `/de/fahrplan` auf
 *    `/it/orari` bzw. `/en/timetable` weiter, und dafuer brauchte die Seite
 *    `searchParams`. Diese Weiterleitung liegt jetzt in `src/middleware.ts`:
 *    die kennt den Pfad ohnehin und schickt fremdsprachige Aufrufe um, bevor
 *    eine Seite gerendert wird.
 */
export default function Page() {
  return <TimetableApp />;
}

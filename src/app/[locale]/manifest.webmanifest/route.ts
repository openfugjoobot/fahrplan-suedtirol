import { NextResponse } from "next/server";
import { appPath, isLocale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";

/**
 * Web-App-Manifest je Sprache.
 *
 * Der Name der installierten App kommt aus dem Katalog des Aufrufs: Wer die
 * Seite auf Italienisch installiert, bekommt „orari·alto adige" auf dem
 * Startbildschirm. Eine gemeinsame Datei muesste sich fuer eine Sprache
 * entscheiden — genau das war vorher der Fall (immer Deutsch).
 *
 * Als Route statt als `manifest.ts`, weil die Sprache im Pfad steckt.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ locale: string }> },
) {
  const { locale } = await params;
  const sprache = isLocale(locale) ? locale : "en";
  const messages = getMessages(sprache);

  /*
    Kurzform fuer den Startbildschirm. Vorher wurde der Titel am „·" geteilt,
    und dabei fiel die Haelfte weg: auf dem Homescreen stand nur „fahrplan"
    statt „fahrplan·südtirol". Android und iOS kuerzen lange Namen selbst —
    der kurze Name soll kuerzer sein, aber nicht verstuemmelt. Die Kuerzung
    steht deshalb im Katalog (`app.shortName`) und ist uebersetzt.
  */
  const kurz = messages["app.shortName"];

  return NextResponse.json(
    {
      name: messages["app.title"],
      short_name: kurz,
      description: messages["app.description"],
      lang: sprache,
      /*
        Die installierte App startet in der Fahrplanauskunft, nicht auf der
        Landing Page (30.10.). Die Landing Page ist der Einstieg der Website;
        wer die App installiert, will sie benutzen.
      */
      /*
        Sprachpfad der Auskunft: /de/fahrplan, /it/orari, /en/timetable.

        BEWUSST ohne Query-Parameter: Chrome bot mit `?source=pwa` nur noch
        „Verknuepfung erstellen" an statt „App installieren", obwohl die
        Installability-Pruefung keine Fehler meldete (gemeldet 12.11.). Die
        `start_url` muss fuer die Installation ohne Umweg aufloesen.
      */
      start_url: `/${appPath(sprache)}`,
      /*
        Navigationsbereich der installierten App: die GANZE Adresse, nicht nur
        die Sprache des Manifests.

        Ohne `scope` gilt der Ordner der `start_url` (`/de/`, `/it/`, `/en/`).
        Wechselte man in der installierten App die Sprache oder öffnete die
        Landing Page einer anderen Sprache, lag das Ziel AUSSERHALB dieses
        Bereichs — Android öffnete dafür einen Browser-Tab (Custom Tab) mit
        Web-Leiste, statt in der App zu bleiben (gemeldet 13.12.: „auf
        Italienisch und Englisch erscheint oben die Webleiste"). Mit `/` deckt
        die App alle Sprachen ab; `start_url` bleibt die Auskunft der
        Installationssprache.
      */
      scope: "/",
      display: "standalone",
      background_color: "#0D7AAC",
      theme_color: "#0D7AAC",
      /*
        `any` (randlos, deckend) getrennt von `maskable` (verkleinert). Siehe
        `src/app/manifest.ts`: aus dem `any`-Icon baut Android den Splashscreen,
        und nur dort darf die Kante mit `background_color` verschmelzen.
      */
      /*
        Chrome verlangt fuer „App installieren" mindestens ein PNG in 192x192
        (Splashscreen) und eins in 512x512 (Startbildschirm). Die 192er fehlten
        hier — die Dateien lagen im `public/`, standen aber nicht im Manifest.
        Folge: Chrome bot nur „Verknuepfung erstellen" an, ohne einen Fehler zu
        nennen (gemeldet 12.11.). Die SVG in `any` bleibt als zusaetzliche
        Quelle; sie ersetzt PNG nicht.
      */
      icons: [
        { src: "/icon-any-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icon-any-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icon-any-512.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
        { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    {
      headers: {
        "Content-Type": "application/manifest+json",
        "Cache-Control": "public, max-age=3600",
      },
    },
  );
}

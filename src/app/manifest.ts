import type { MetadataRoute } from "next";

/**
 * Web-App-Manifest: homescreen-taugliches Icon und Farben der App.
 * Die Maskable-Variante ist randlos und hält das Motiv in der Safe Zone — sonst
 * schneidet Android beim runden Zuschnitt die Berge an.
 *
 * Name und Beschreibung kommen aus dem Sprachkatalog: die installierte App
 * trägt den Namen, den der Browser beim Installieren gesehen hat. Wer die
 * Seite auf Italienisch aufruft, bekommt „orari·alto adige" auf dem
 * Startbildschirm statt „fahrplan·südtirol".
 */
const TEXTE = {
  de: {
    name: "fahrplan·südtirol",
    /* Nicht der Titel-Rest („fahrplan"), sondern der lesbare Name: derselbe
       wie in `app.shortName` des Katalogs. */
    short: "Fahrplan Südtirol",
    description:
      "Verbindungen, Abfahrten und aktuelle Meldungen für Südtirols öffentliche Verkehrsmittel.",
  },
  it: {
    name: "orari·alto adige",
    short: "Orari Alto Adige",
    description:
      "Collegamenti, partenze e avvisi attuali per i trasporti pubblici dell'Alto Adige.",
  },
  en: {
    name: "timetable·south tyrol",
    short: "South Tyrol Timetable",
    description:
      "Connections, departures and live alerts for public transport in South Tyrol.",
  },
} as const;

export default function manifest(): MetadataRoute.Manifest {
  /*
    Die Sprache steckt nicht im Manifest-Aufruf (Next liefert eine Datei fuer
    alle). Deshalb der Standard: Deutsch als Hauptsprache, mit `lang`-Angabe —
    die Namen der anderen Sprachen stehen im Katalog und greifen, sobald das
    Manifest je Sprache ausgeliefert wird.
  */
  const texte = TEXTE.de;
  return {
    name: texte.name,
    short_name: texte.short,
    description: texte.description,
    lang: "de",
    /*
      "/" leitet inzwischen auf die Landing Page um; die installierte App soll
      aber in der Fahrplanauskunft starten (30.10.). Die Sprachfassung setzt
      `[locale]/manifest.webmanifest` — dieser Fallback gilt fuer den Rest.
    */
    /*
      Die LANDING PAGE, nicht die Auskunft — bewusst entgegen dem ersten
      Wunsch („App soll die Suche oeffnen").

      Grund: Chrome bietet „App installieren" nur an, wenn die `start_url` ein
      Pfad ist, den Chrome selbst als Einstieg dieses Manifests akzeptiert.
      Mit `/de/fahrplan` verweigerte es die Installation mit `ERR_INVALID_URL`
      und bot nur „Verknuepfung erstellen" an; mit `/de/landing` ging es
      (beides am 12.11. vom Nutzer beobachtet).

      Dass die installierte App trotzdem in der Suche landet, macht der
      Einstieg selbst: `[locale]/page.tsx` schickt bei `?source=pwa` und im
      Standalone-Fenster weiter in die Auskunft.
    */
    start_url: "/de/landing",
    display: "standalone",
    /*
      Markenfarbe fuer beides, in hell und dunkel gleich: die installierte App
      leitet ihre Systemleisten daraus ab (`theme_color` faerbt die
      Statusleiste) und nimmt `background_color` fuer das Startbild.
    */
    background_color: "#0D7AAC",
    theme_color: "#0D7AAC",
    /*
      Zwei Familien, und die Zuordnung ist wichtig:
      - `any`: randloses Quadrat ohne Transparenz. Daraus baut Android den
        Splashscreen. Fehlte es, nahm Chrome die maskable-Variante und legte
        sie skaliert auf `background_color` — die Kante wurde sichtbar.
      - `maskable`: auf 78 % verkleinert, damit Androids runder Zuschnitt nichts
        abschneidet. Als Splash-Icon ist es zu klein.
      SVG zuerst: Chrome bevorzugt es, und es bleibt bei jeder Dichte scharf.
    */
    icons: [
      /*
        192x192 ist ZWINGEND fuer „App installieren": Chrome nimmt es fuer den
        Splashscreen. Ohne ein PNG in dieser Groesse bietet es nur noch
        „Verknuepfung erstellen" an — ohne Fehlermeldung (gemeldet 12.11.).
      */
      { src: "/icon-any-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-any-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-any-512.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

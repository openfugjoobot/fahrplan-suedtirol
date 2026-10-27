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
    start_url: "/",
    display: "standalone",
    /*
      Markenfarbe fuer beides, in hell und dunkel gleich: die installierte App
      leitet ihre Systemleisten daraus ab (`theme_color` faerbt die
      Statusleiste) und nimmt `background_color` fuer das Startbild.
    */
    background_color: "#0D7AAC",
    theme_color: "#0D7AAC",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

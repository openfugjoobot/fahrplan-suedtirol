import type { MetadataRoute } from "next";

/**
 * Web-App-Manifest: homescreen-taugliches Icon und Farben der App.
 * Die Maskable-Variante ist randlos und hält das Motiv in der Safe Zone — sonst
 * schneidet Android beim runden Zuschnitt die Berge an.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "fahrplan·südtirol",
    short_name: "fahrplan",
    description: "Verbindungen, Abfahrten und aktuelle Meldungen für Südtirols öffentliche Verkehrsmittel.",
    start_url: "/",
    display: "standalone",
    /*
      Dunkle Werte, und zwar aus einem Grund: die installierte App leitet ihre
      Systemleisten aus diesen beiden Farben ab. Mit der hellen Markenfarbe
      blieb die Android-Navigationsleiste weiss. `theme_color` faerbt die
      Statusleiste und (nach Chromes Korrektur zu Fehler 40759522) auch die
      Navigationsleiste; `background_color` ist das Startbild.
      Werte wie im dunklen Satz der App: theme #161B1E (Flaeche),
      background #0E1214 (Grund).
    */
    background_color: "#0E1214",
    theme_color: "#161B1E",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

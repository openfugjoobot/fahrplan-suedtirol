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
      Startbild der installierten App. Vorher weiss, was im Dunkelmodus wie ein
      Fehler aussah. Jetzt die Markenfarbe: sie passt zum App-Symbol (derselbe
      Blauverlauf) und wirkt in beiden Darstellungen gewollt. Das Startbild
      laesst sich nicht je Darstellung setzen, der Manifest-Wert gilt beim
      Installieren.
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

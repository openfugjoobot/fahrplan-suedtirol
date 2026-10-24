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
    background_color: "#FFFFFF",
    theme_color: "#0D7AAC",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

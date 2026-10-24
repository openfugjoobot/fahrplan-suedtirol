import type { Metadata, Viewport } from "next";
import { fontArchivo, fontBricolage } from "@/styles/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "fahrplan·südtirol",
  description: "Verbindungen, Abfahrten und aktuelle Meldungen für Südtirols öffentliche Verkehrsmittel.",
  applicationName: "Fahrplan Südtirol",
  // Favicon kommt aus `src/app/icon.svg` (Next setzt den Link selbst); hier die
  // PNG-Fassungen für aeltere Browser und den Startbildschirm.
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0D7AAC",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" className={`${fontArchivo.variable} ${fontBricolage.variable}`}>
      <body>{children}</body>
    </html>
  );
}

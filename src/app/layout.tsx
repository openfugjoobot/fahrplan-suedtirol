import type { Metadata, Viewport } from "next";
import { fontArchivo, fontBricolage } from "@/styles/fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: "fahrplan·südtirol",
  description: "Verbindungen, Abfahrten und aktuelle Meldungen für Südtirols öffentliche Verkehrsmittel.",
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

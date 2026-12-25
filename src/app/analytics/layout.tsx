import type { Metadata } from "next";
import { THEME_BOOT_SCRIPT } from "@/components/shell/theme";
import { fontArchivo, fontBricolage } from "@/styles/fonts";
import "../globals.css";
import "./analytics.css";

/*
  Zweites Wurzel-Layout neben `[locale]`: das Dashboard hat keine Sprache im
  Pfad und erbt den App-Rahmen nicht. Es nutzt dieselben Tokens und Schriften,
  damit hell/dunkel und die Schriftgröße aus der App weiter gelten.

  `noindex` steht zusätzlich in `next.config.ts` (Header) und in `robots.ts` —
  die Seite ist nirgends verlinkt.
*/

export const metadata: Metadata = {
  title: "Nutzung · fahrplan·südtirol",
  robots: { index: false, follow: false, nocache: true },
};

export default function AnalyticsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="de"
      className={`${fontArchivo.variable} ${fontBricolage.variable}`}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="an-body">{children}</body>
    </html>
  );
}

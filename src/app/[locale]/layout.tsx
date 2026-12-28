import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { LOCALES, appPath, isLocale, type Locale } from "@/i18n/config";
import { getMessages } from "@/i18n/messages";
import { INSTALL_CAPTURE } from "@/components/pwa/capture";
import { THEME_BOOT_SCRIPT } from "@/components/shell/theme";
import { TEXT_SIZE_BOOT_SCRIPT } from "@/components/shell/textSize";
import { SEARCH_MODE_BOOT_SCRIPT } from "@/components/search/searchMode";
import { I18nProvider } from "@/i18n/provider";
import { fontArchivo, fontBricolage } from "@/styles/fonts";
import { THEME_COLOR } from "@/styles/theme.generated";
import { Providers } from "./providers";
import "../globals.css";
import "@/components/landing/landing.css";

/**
 * Die Sprache steht im ersten URL-Segment (`/de`, `/it`, `/en`). Damit ist sie
 * teilbar, ueberlebt das Neuladen und die App kann sie serverseitig setzen —
 * `lang` am <html> gehoert dazu (Vorlesen, Silbentrennung, Datumsformate).
 */
export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const messages = getMessages(isLocale(locale) ? locale : "en");
  return {
    title: messages["app.title"],
    description: messages["app.description"],
    applicationName: messages["app.applicationName"],
    /*
      Feste Basis fuer alle relativen Metadaten — und zwar fest getippt.

      `VERCEL_PROJECT_PRODUCTION_URL` ist hier NICHT brauchbar: Vercel gibt
      darin die zuerst zugewiesene Domain aus, und das ist
      `fahrplan.fugjoo.com`. Damit zeigte die kanonische
      Adresse weiter auf die Domain, die abgeschaltet werden soll, und
      Google indexierte die falsche URL.

      Hauptadresse steht in AGENTS.md: `https://fahrplan-suedtirol.vercel.app`.
      Wer sie aendert, aendert sie hier mit.
    */
    metadataBase: new URL("https://fahrplan-suedtirol.vercel.app"),
    // Jede Sprachfassung zeigt auf sich selbst und auf alle anderen —
    // sonst indexiert Google nur die zufaellig zuerst gefundene.
    alternates: {
      /*
        Kanonisch ist die Auskunft, nicht die Landing Page: sie ist der
        Inhalt, den Menschen suchen und teilen, und die `start_url` der App.
      */
      canonical: `/${appPath(isLocale(locale) ? locale : "en")}`,
      languages: Object.fromEntries(LOCALES.map((entry) => [entry, `/${entry}`])),
    },
    /*
      Manifest je Sprache: der Name, den die installierte App auf dem
      Startbildschirm traegt, kommt aus dem Katalog dieses Aufrufs. Eine
      gemeinsame Datei muesste sich fuer eine Sprache entscheiden.

      Next nimmt das Manifest aus der Wurzel (`src/app/manifest.ts`) VOR
      diesem Eintrag — file-based metadata gewinnt immer (12.11.). Die Wurzel
      lieferte `/de/landing` und hat damit jede Sprachfassung ueberschrieben;
      im ausgelieferten HTML von `/de/fahrplan` stand deshalb die Landing Page
      als Manifest. Die Wurzeldatei ist entfernt, dieses Manifest ist das
      einzige. Der Test `src/app/__tests__/manifest.test.ts` prueft, dass sie
      nicht zurueckkommt.
    */
    manifest: `/${locale}/manifest.webmanifest`,
    icons: {
      /*
        Favicon = vereinfachtes Motiv (nur Linie und drei Halte): bei 16 px im
        Tab verschwinden Fahrzeuge und Berge. Das App-Icon behaelt das volle
        Motiv — dort ist Platz.
      */
      icon: [
        { url: "/favicon.svg", type: "image/svg+xml" },
        { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
        { url: "/favicon-16.png", sizes: "16x16", type: "image/png" },
      ],
      apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  /*
    Bis unter die Systemleisten zeichnen. Nur so kann die App-Farbe im Bereich
    der Android-Navigationsleiste durchscheinen; ohne diese Angabe malt das
    System dort seine eigene Farbe (im Hellmodus weiss). Die Inhalte ruecken
    ueber `env(safe-area-inset-*)` wieder ins Sichtbare.
  */
  viewportFit: "cover",
  /*
    Browser-Leiste: ein Wert fuer beide Darstellungen, naemlich die
    Markenfarbe. So bleibt die Leiste in hell und dunkel dieselbe, und sie
    passt zum Manifest der installierten App.
  */
  themeColor: THEME_COLOR,
};


export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  // Unbekannte Sprache im Pfad: 404 statt stiller Umschaltung — sonst gaebe es
  // beliebig viele Adressen mit identischem Inhalt.
  if (!isLocale(locale)) notFound();
  const messages = getMessages(locale as Locale);
  return (
    /*
      `suppressHydrationWarning`: Das Boot-Skript im <head> setzt
      `data-theme`/`data-install` am <html> VOR dem Laden. Server und Client
      stimmen darin nie ueberein — React hat darauf mit einer Hydration-Warnung
      auf jeder Seite geantwortet und den Baum verworfen.
      Die Abweichung ist Absicht: das Attribut steht schon richtig, bevor der
      erste Frame gezeichnet wird.
    */
    <html
      lang={locale}
      className={`${fontArchivo.variable} ${fontBricolage.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/*
          Sagt dem Browser, welche Schemata die Seite kennt. Genau genommen
          reicht die CSS-Eigenschaft `color-scheme` (sie folgt dem Theme), aber
          die Angabe hier wirkt schon beim ersten Zeichnen, bevor CSS greift.
          Bewusst "light dark", nicht nur "dark": die App hat beide
          Darstellungen, und ein festes "dark" wuerde helle Seiten falsch
          ankuendigen.
        */}
        <meta name="color-scheme" content="light dark" />
        {/*
          Darstellung VOR der App setzen. Sonst startet sie hell und schaltet
          erst nach dem Laden um: in der installierten App ein heller Blitz.
        */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/*
          Schriftgroesse VOR dem ersten Bild setzen — sonst startet die App bei
          Normal und springt erst nach dem Laden auf die gewaehlte Groesse.
        */}
        <script dangerouslySetInnerHTML={{ __html: TEXT_SIZE_BOOT_SCRIPT }} />
        {/*
          Suchmodus VOR dem ersten Bild setzen: sonst blitzte beim Neuladen im
          Schnellwahl-Modus kurz die normale Maske auf.
        */}
        <script dangerouslySetInnerHTML={{ __html: SEARCH_MODE_BOOT_SCRIPT }} />
        {/* Muss vor der App laufen, deshalb inline und nicht als Modul. */}
        <script dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE }} />
      </head>
      <body>
        <I18nProvider locale={locale as Locale} messages={messages}>
          <Providers>{children}</Providers>
        </I18nProvider>
      </body>
    </html>
  );
}

import localFont from "next/font/local";

/** Archivo — funktionale Schrift für Text, Zeiten und Aktionen. */
export const fontArchivo = localFont({
  src: [
    { path: "../../public/fonts/Archivo-Regular.woff2", weight: "400", style: "normal" },
    { path: "../../public/fonts/Archivo-Medium.woff2", weight: "500", style: "normal" },
    /*
      600 fehlte: 45 Stellen im UI fragen `font-semibold` an, der Browser
      ersetzte das still durch die 700er-Face — Text wirkte dort fetter als
      gedacht (aufgefallen in der Suchmaske, 12.12.). Instanz aus der
      mitgelieferten Variable-Datei, auf Latin + Satzzeichen + Pfeile gekürzt.
    */
    { path: "../../public/fonts/Archivo-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "../../public/fonts/Archivo-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-archivo",
  display: "swap",
});

/** Bricolage Grotesque — nur Marke und Flächenüberschriften. */
export const fontBricolage = localFont({
  src: [
    { path: "../../public/fonts/BricolageGrotesque-SemiBold.woff2", weight: "600", style: "normal" },
    { path: "../../public/fonts/BricolageGrotesque-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-bricolage",
  display: "swap",
});

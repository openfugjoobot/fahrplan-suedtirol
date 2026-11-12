import { redirect } from "next/navigation";
import { appPath, isLocale } from "@/i18n/config";

/**
 * `/<locale>` ist der Einstieg der Website und zeigt die Landing Page.
 *
 * Die Landing Page liegt unter `/<locale>/landing`; damit ihre Adresse die
 * kanonische bleibt (Sprachlinks, Teilen, Suchmaschinen), wird hier umgeleitet
 * statt doppelt gerendert. Die Fahrplanauskunft liegt unter `/<locale>/fahrplan`.
 *
 * Ausnahme: kommt der Aufruf aus der installierten App, geht es direkt in die
 * Auskunft. Wer die App installiert, will sie benutzen — nicht den Auftakt der
 * Website lesen (Wunsch 12.11.).
 *
 * Erkennungsmerkmal ist `Sec-Fetch-Site: none` zusammen mit dem fehlenden
 * Referer: so startet ein eigenes App-Fenster, waehrend ein Klick in der
 * Adressleiste einen Referer oder `same-origin` mitschickt. Ein
 * `?source=pwa` in der `start_url` waere einfacher, aber Chrome bietet damit
 * nur noch „Verknuepfung erstellen" an (gemeldet 12.11.).
 */
export default async function LocaleIndex({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ source?: string }>;
}) {
  const { locale } = await params;
  const { source } = await searchParams;
  const sprache = isLocale(locale) ? locale : "en";
  /*
    Nur `?source=pwa` entscheidet. Der fruehere Kopfzeilen-Trick
    (`Sec-Fetch-Site: none`) traf AUCH den normalen Aufruf aus der
    Adressleiste — dann landete `fahrplan-suedtirol.vercel.app` in der
    Auskunft statt auf der Landing Page, und Chrome verweigerte die
    Installation, weil die Manifest-Seite nicht die Startseite war
    (gemessen 12.11.).
  */
  if (source === "pwa") return redirect(`/${appPath(sprache)}`);
  return redirect(`/${sprache}/landing`);
}


import { redirect } from "next/navigation";
import { appPath, isLocale } from "@/i18n/config";

/**
 * `/<locale>` ist der Einstieg der Website und zeigt die Landing Page.
 *
 * Die Landing Page liegt unter `/<locale>/landing`; damit ihre Adresse die
 * kanonische bleibt (Sprachlinks, Teilen, Suchmaschinen), wird hier umgeleitet
 * statt doppelt gerendert. Die Fahrplanauskunft liegt unter `/<locale>/fahrplan`.
 *
 * Ausnahme: kommt der Aufruf aus der installierten App (`?source=pwa`, gesetzt
 * in `start_url`), geht es direkt in die Auskunft. Wer die App installiert,
 * will sie benutzen — nicht den Auftakt der Website lesen (Wunsch 12.11.).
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
  if (source === "pwa") return redirect(`/${appPath(sprache)}`);
  return redirect(`/${sprache}/landing`);
}

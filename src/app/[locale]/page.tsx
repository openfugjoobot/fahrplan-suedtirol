import { redirect } from "next/navigation";
import { isLocale } from "@/i18n/config";

/**
 * `/<locale>` ist der Einstieg der Website und zeigt die Landing Page.
 *
 * Die Landing Page liegt unter `/<locale>/landing`; damit ihre Adresse die
 * kanonische bleibt (Sprachlinks, Teilen, Suchmaschinen), wird hier umgeleitet
 * statt doppelt gerendert. Die Fahrplanauskunft liegt unter `/<locale>/fahrplan`.
 */
export default async function LocaleIndex({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return redirect(`/${isLocale(locale) ? locale : "en"}/landing`);
}

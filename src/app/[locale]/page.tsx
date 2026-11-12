import { redirect } from "next/navigation";
import { headers } from "next/headers";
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
  if (source === "pwa" || (await istAppStart())) return redirect(`/${appPath(sprache)}`);
  return redirect(`/${sprache}/landing`);
}

/**
 * Startet hier die installierte App? Nur dann `true`.
 *
 * Der Parameter `source=pwa` bleibt als Merkmal drin: aeltere Manifeste und
 * geteilte Links koennen ihn tragen. Fuer den Start aus dem Icon gilt
 * `Sec-Fetch-Site: none` ohne Referer.
 */
async function istAppStart(): Promise<boolean> {
  const kopf = await headers();
  const site = kopf.get("sec-fetch-site");
  const referer = kopf.get("referer");
  return site === "none" && !referer;
}

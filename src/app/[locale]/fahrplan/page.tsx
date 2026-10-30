import { redirect } from "next/navigation";
import { APP_PATH, isLocale } from "@/i18n/config";
import { TimetableApp } from "@/components/TimetableApp";

/**
 * Altpfad der Auskunft.
 *
 * Bis 30.10. lag die Auskunft in allen Sprachen unter `/<locale>/fahrplan`. Seit
 * die Adresse uebersetzt ist (`/de/fahrplan`, `/it/orari`, `/en/timetable`),
 * leitet diese Route weiter — geteilte Links aus der Zeit davor bleiben damit
 * gueltig, samt Suchparametern.
 */
export default async function Altpfad({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string") qs.set(key, value);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  /*
    Deutsch liegt hier selbst: „fahrplan" IST die deutsche Adresse. Fuer
    Italienisch und Englisch ist dieser Pfad nur der Altpfad — dort wird auf
    den uebersetzten Namen weitergeleitet (`/it/orari`, `/en/timetable`).
  */
  if (locale === "de") return <TimetableApp />;
  const ziel = `/${isLocale(locale) ? locale : "en"}/${APP_PATH[isLocale(locale) ? locale : "en"]}${suffix}`;
  return redirect(ziel);
}

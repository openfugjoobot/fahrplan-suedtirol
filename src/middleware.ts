import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, detectLocale, isLocale, localeFromPathname } from "@/i18n/config";

/**
 * Sprache aus der Adresse, sonst aus dem Cookie, sonst aus der Browsersprache.
 *
 * Ohne Sprachpraefix wird NICHT ausgeliefert, sondern umgeleitet: jede Seite
 * hat genau eine Adresse je Sprache (`/de`, `/it`, `/en`). Ein Rewrite wuerde
 * zwei Adressen mit demselben Inhalt erzeugen — schlecht fuer Teilen und
 * Suchmaschinen.
 *
 * Neu (30.10.): `/<locale>` allein zeigt die LANDING PAGE. Die Fahrplanauskunft
 * liegt unter `/<locale>/fahrplan`. Wer einen Link auf die Auskunft hat, landet
 * also direkt dort, ohne durch den Auftakt zu muessen.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ausPfad = localeFromPathname(pathname);

  if (ausPfad) {
    const antwort = NextResponse.next();
    // Sprache merken: der naechste Besuch von "/" landet direkt richtig.
    if (request.cookies.get(LOCALE_COOKIE)?.value !== ausPfad) {
      antwort.cookies.set(LOCALE_COOKIE, ausPfad, {
        path: "/",
        maxAge: 60 * 60 * 24 * 365,
        sameSite: "lax",
      });
    }
    return antwort;
  }

  const ausCookie = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale =
    ausCookie && isLocale(ausCookie)
      ? ausCookie
      : detectLocale(request.headers.get("accept-language"));

  const url = request.nextUrl.clone();
  /*
    Suchparameter bleiben erhalten — die App liest daraus ihre Deep-Links.
    Wichtig auch fuer `?source=pwa`: der Start der installierten App geht auf
    "/", wird hier auf "/<locale>" umgeleitet, und die Seite entscheidet anhand
    des Parameters, ob Auskunft oder Landing Page kommt (Wunsch 12.11.).
  */
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  /*
    Nicht anfassen: die API (die App ruft sie selbst auf), Next-Interna und
    alles mit Dateiendung (Icons, Manifest, Schriften).
  */
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};

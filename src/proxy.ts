import { NextResponse, type NextRequest } from "next/server";
import {
  APP_PATH,
  LOCALE_COOKIE,
  detectLocale,
  isLocale,
  localeFromPathname,
} from "@/i18n/config";

/**
 * Altpfade der Auskunft: `/it/fahrplan` und `/en/fahrplan` heissen seit 30.10.
 * `/it/orari` bzw. `/en/timetable`.
 * Die Weiterleitung steht hier und nicht mehr in der Seite: als die Seite sie
 * selbst erledigte, brauchte sie `searchParams`, war damit dynamisch, und Next
 * streamte den Kopf so, dass der Manifest-Link im `<body>` landete. Chrome
 * findet dort kein Manifest und bietet die Installation nicht an. Die Middleware kennt den Pfad ohnehin.
 */
function altpfadZiel(pathname: string): string | null {
  const treffer = /^\/(de|it|en)\/fahrplan(\/.*)?$/.exec(pathname);
  if (!treffer) return null;
  const [, locale, rest = ""] = treffer;
  if (locale === "de") return null;
  return `/${locale}/${APP_PATH[locale as "it" | "en"]}${rest}`;
}

/**
 * Sprache aus der Adresse, sonst aus dem Cookie, sonst aus der Browsersprache.
 * Ohne Sprachpraefix wird NICHT ausgeliefert, sondern umgeleitet: jede Seite
 * hat genau eine Adresse je Sprache (`/de`, `/it`, `/en`). Ein Rewrite wuerde
 * zwei Adressen mit demselben Inhalt erzeugen — schlecht fuer Teilen und
 * Suchmaschinen.
 * Neu (30.10.): `/<locale>` allein zeigt die LANDING PAGE. Die Fahrplanauskunft
 * liegt unter `/<locale>/fahrplan`. Wer einen Link auf die Auskunft hat, landet
 * also direkt dort, ohne durch den Auftakt zu muessen.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  /*
    Altpfad VOR allem anderen: `/it/fahrplan` darf nie die deutsche Auskunft
    rendern. Suchparameter bleiben erhalten (Deep-Links der App).
  */
  const ziel = altpfadZiel(pathname);
  if (ziel) {
    const url = request.nextUrl.clone();
    url.pathname = ziel;
    return NextResponse.redirect(url);
  }

  const ausPfad = localeFromPathname(pathname);

  if (ausPfad) {
    const antwort = NextResponse.next();
    // Sprache merken: der naechste Besuch von "/" landet direkt richtig.
    if (request.cookies.get(LOCALE_COOKIE)?.value !== ausPfad) {
      /*
        Cookie in der Objektform setzen.

        Die alte Form `set(name, value, optionen)` wirft seit Next 16 in jeder
        Anfrage `TypeError: headers.hasOwnProperty is not a function` — die
        Antwort fiel dann mit 500 aus, und zwar auf *jeder* Route (gemessen
        29.12.: 154 von 210 E2E-Tests rot, alle Seiten 500). Die Objektform ist
        die dokumentierte und laeuft durch.
      */
      antwort.cookies.set({
        name: LOCALE_COOKIE,
        value: ausPfad,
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
    des Parameters, ob Auskunft oder Landing Page kommt.
  */
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  /*
    Nicht anfassen: die API (die App ruft sie selbst auf), das interne Dashboard
    unter `/analytics` (kein Sprachpfad, kein Cookie), Next-Interna und alles
    mit Dateiendung (Icons, Manifest, Schriften).

    `/it/fahrplan` und `/en/fahrplan` muessen MIT durch — die Regel greift auf
    alles ohne Dateiendung.
  */
  matcher: ["/((?!api|analytics|_next|.*\\..*).*)"],
};

"use client";

import Link from "next/link";
import { useLayoutEffect } from "react";
import { Icon } from "@/components/ui/Icon";
import { applyStoredTheme } from "@/components/shell/theme";
import { applyStoredTextSize } from "@/components/shell/textSize";
import { useLocale, useT } from "@/i18n/provider";
import { appPath } from "@/i18n/config";

/**
 * 404 innerhalb eines Sprachabschnitts. Sie erbt das Layout, deshalb stehen
 * Sprache und Katalog schon bereit; die Adresse fällt automatisch in die
 * richtige Sprache.
 *
 * Zwei Eigenheiten dieser Route, die den Aufbau erklären:
 * 1. Sie wird im Browser gerendert. Das Theme-Skript im Kopf kommt hier als
 *    Teil von React und läuft deshalb NICHT, also wendet die Seite die
 *    gespeicherte Darstellung selbst an (`applyStoredTheme`, vor dem Zeichnen).
 * 2. Sie lädt ein eigenes CSS-Bündel, in dem einzelne Utilities fehlen. Deshalb
 *    sind die Klassen hier ausgeschrieben (`fp-notfound*`) und kommen aus den
 *    Tokens; mit Utilities stand der Knopftext in derselben Farbe wie der
 *    Hintergrund.
 */
export default function NotFound() {
  const t = useT();
  const locale = useLocale();

  // Vor dem ersten Zeichnen, damit kein heller Blitz entsteht und die Schrift
  // gleich in der gewaehlten Groesse steht (das Kopf-Skript laeuft hier nicht).
  useLayoutEffect(() => {
    applyStoredTheme();
    applyStoredTextSize();
  }, []);

  return (
    <main className="fp-notfound">
      <div className="fp-notfound__card">
        {/* Dasselbe Schild, das die Meldungen fuer Linien-Infos benutzen. */}
        <p className="fp-notfound__mark">
          <Icon name="construction" size={24} />
        </p>
        <p className="fp-notfound__code">404</p>
        <h1 className="fp-notfound__title">{t("notFound.title")}</h1>
        <p className="fp-notfound__text">{t("notFound.body")}</p>
        <Link href={`/${appPath(locale)}`} className="fp-notfound__action">
          {t("notFound.action")}
        </Link>
      </div>
    </main>
  );
}

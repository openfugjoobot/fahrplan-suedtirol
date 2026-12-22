"use client";

import { useAppTheme } from "@/hooks/useAppTheme";
import { useT } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/messages";

export interface StripGroup {
  /** Ordnername der Aufnahme in `public/landing/mockups`. */
  name: string;
  /** Bildbeschreibung aus dem Katalog. */
  alt: MessageKey;
  /** Rubrik der Dreiergruppe — dieselbe Einteilung wie in der Auskunft. */
  label: MessageKey;
}

interface Props {
  locale: string;
  groups: readonly StripGroup[];
}

/**
 * Die App-Ansichten als Filmstreifen.
 *
 * Fuenf Gruppen, je eine Aufnahme: was eine Gruppe ausmacht, zeigt das Bild,
 * die Zahl daneben sagt, dass es drei sind. Vorher lief ein Karussell mit
 * fuenfzehn Punkten, alle vier Sekunden weitergeschoben und mit Pause-Knopf —
 * Bewegung, die niemand angefordert hat.
 *
 * Mobil wischt der Streifen mit Snap; ab 900 px stehen alle fuenf nebeneinander.
 */
export function ScreenStrip({ locale, groups }: Props) {
  const t = useT();
  const thema = useAppTheme();

  return (
    <ul
      className="fp-strip"
      /* Der Streifen scrollt mobil: ohne Fokus kommt man mit der Tastatur nicht an die Bilder. */
      tabIndex={0}
      aria-label={t("landing.screensTitle")}
    >
      {groups.map((gruppe) => (
        <li key={gruppe.name} className="fp-strip__item">
          <div className="fp-strip__frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`/landing/mockups/${gruppe.name}-${thema}-${locale}.webp`}
              alt={t(gruppe.alt)}
              width={740}
              height={1532}
              loading="lazy"
            />
          </div>
          <p className="fp-strip__head">
            <span className="fp-strip__label">{t(gruppe.label)}</span>
            <span className="fp-strip__count">{t("landing.screensCount")}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}

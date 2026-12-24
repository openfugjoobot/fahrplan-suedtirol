"use client";

import { Icon } from "@/components/ui/Icon";
import { useT } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/messages";

interface Highlight {
  titel: MessageKey;
  text: MessageKey;
  icon: "clock" | "bus-front" | "traffic-cone";
}

/**
 * Drei Stellen, an denen eine Fahrt kippt: Zeit, Fahrzeug, Störung.
 *
 * Keine drei Karten: eine Definitionsliste mit Haarlinien zwischen den
 * Zeilen. Links das Stichwort mit seinem Zeichen, rechts der Satz dazu.
 */
const HIGHLIGHTS: readonly Highlight[] = [
  { titel: "landing.hl1Title", text: "landing.hl1Body", icon: "clock" },
  { titel: "landing.hl2Title", text: "landing.hl2Body", icon: "bus-front" },
  { titel: "landing.hl3Title", text: "landing.hl3Body", icon: "traffic-cone" },
];

export function FeatureHighlights() {
  const t = useT();
  return (
    <dl className="fp-features__rows">
      {HIGHLIGHTS.map((eintrag) => (
        <div key={eintrag.titel} className="fp-features__row">
          <dt className="fp-features__term">
            <Icon name={eintrag.icon} size={17} />
            {t(eintrag.titel)}
          </dt>
          <dd className="fp-features__desc">{t(eintrag.text)}</dd>
        </div>
      ))}
    </dl>
  );
}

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
 * Drei Dinge, die unterwegs den Unterschied machen.
 *
 * Keine drei Karten mehr: eine Definitionsliste mit Haarlinien zwischen den
 * Zeilen. Links das Stichwort mit seinem Zeichen, rechts der Satz dazu. Das
 * traegt dieselbe Information, ohne eine zweite Kachelwand zu bauen.
 */
const HIGHLIGHTS: readonly Highlight[] = [
  { titel: "landing.hl1Title", text: "landing.hl1Body", icon: "clock" },
  { titel: "landing.hl2Title", text: "landing.hl2Body", icon: "bus-front" },
  { titel: "landing.hl3Title", text: "landing.hl3Body", icon: "traffic-cone" },
];

/** Der Rest als eine Zeile — was ohnehin da ist, braucht keinen Absatz. */
const REST: readonly MessageKey[] = [
  "landing.f5Title",
  "landing.f9Title",
  "landing.f3Title",
  "landing.f15Title",
];

export function FeatureHighlights() {
  const t = useT();
  return (
    <>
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
      <p className="fp-features__more">
        <span className="fp-features__moreLabel">{t("landing.featuresRest")}</span>
        <span className="fp-features__moreList">
          {REST.map((schluessel) => (
            <span key={schluessel} className="fp-features__moreItem">
              {t(schluessel)}
            </span>
          ))}
        </span>
      </p>
    </>
  );
}

"use client";

import { Icon } from "@/components/ui/Icon";
import { useT } from "@/i18n/provider";
import type { MessageKey } from "@/i18n/messages";

interface Highlight {
  titel: MessageKey;
  text: MessageKey;
  icon: "clock" | "bus-front" | "traffic-cone";
}

/** Drei Dinge, die unterwegs den Unterschied machen. */
const HIGHLIGHTS: readonly Highlight[] = [
  { titel: "landing.hl1Title", text: "landing.hl1Body", icon: "clock" },
  { titel: "landing.hl2Title", text: "landing.hl2Body", icon: "bus-front" },
  { titel: "landing.hl3Title", text: "landing.hl3Body", icon: "traffic-cone" },
];

/** Der Rest: eine Zeile je Sache, keine zweite Wand aus Absaetzen. */
const REST: readonly MessageKey[] = [
  "landing.f1Title",
  "landing.f5Title",
  "landing.f9Title",
  "landing.f3Title",
  "landing.f15Title",
];

/**
 * Was die App kann — als drei Karten plus kurze Liste.
 *
 * Vorher standen acht gleiche Kisten mit Absatz untereinander; sie sagten
 * nichts Ueber das Produkt und lasen sich wie jede Produktseite. Drei
 * Gewichtungen reichen, der Rest steht als Zeile da.
 */
export function FeatureHighlights() {
  const t = useT();
  return (
    <div className="fp-features">
      <div className="fp-features__grid">
        {HIGHLIGHTS.map((eintrag) => (
          <article key={eintrag.titel} className="fp-feature">
            <span className="fp-feature__icon">
              <Icon name={eintrag.icon} size={20} />
            </span>
            <h3 className="fp-feature__title">{t(eintrag.titel)}</h3>
            <p className="fp-feature__body">{t(eintrag.text)}</p>
          </article>
        ))}
      </div>
      <div className="fp-features__rest">
        <p className="fp-features__restLabel">{t("landing.featuresRest")}</p>
        <ul className="fp-features__list">
          {REST.map((schluessel) => (
            <li key={schluessel} className="fp-features__item">
              <Icon name="circle-check" size={14} />
              {t(schluessel)}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

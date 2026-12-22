"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { REDUCED_MOTION_QUERY, prefersReducedMotion } from "@/lib/motion";
import { useT } from "@/i18n/provider";
import type { Locale } from "@/i18n/config";
import type { MessageKey } from "@/i18n/messages";

interface Etappe {
  titel: MessageKey;
  text: MessageKey;
  icon: "footprints" | "bus" | "repeat" | "map-pin";
  zeit: string;
}

/**
 * Die Beispiel-Fahrt der Sektion. Zeiten sind illustrativ — die Sektion zeigt,
 * wie der Begleiter denkt, nicht die echte Fahrt eines Lesers.
 */
const ETAPPEN: readonly Etappe[] = [
  { titel: "landing.compStage1Title", text: "landing.compStage1Body", icon: "footprints", zeit: "14:20" },
  { titel: "landing.compStage2Title", text: "landing.compStage2Body", icon: "bus", zeit: "14:28" },
  { titel: "landing.compStage3Title", text: "landing.compStage3Body", icon: "repeat", zeit: "14:41" },
  { titel: "landing.compStage4Title", text: "landing.compStage4Body", icon: "map-pin", zeit: "14:52" },
];

interface Props {
  locale: Locale;
}

/**
 * Fahrtbegleiter als erzaehlte Fahrt.
 *
 * Die Etappen leuchten nacheinander auf, waehrend die Sektion durchs Bild
 * wandert (Fortschritt aus der Scroll-Position, ein rAF pro Bewegung). Bei
 * „Bewegung reduzieren" ist alles sofort fertig und es haengt kein Zuhoerer
 * am Fenster — die Inhalte sind identisch.
 */
export function CompanionShowcase({ locale }: Props) {
  const t = useT();
  const thema = useAppTheme();
  const reduzieren = useMediaQuery(REDUCED_MOTION_QUERY);
  const [fortschritt, setFortschritt] = useState(0);
  const ketteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduzieren || prefersReducedMotion()) {
      setFortschritt(1);
      return;
    }
    let bild = 0;
    const messen = () => {
      const el = ketteRef.current;
      if (!el) return;
      const kasten = el.getBoundingClientRect();
      if (kasten.height <= 0) return;
      /* Wie weit die Kette durch das untere Drittel des Fensters gewandert ist. */
      const p = (window.innerHeight * 0.9 - kasten.top) / (kasten.height * 0.9);
      setFortschritt(Math.max(0, Math.min(1, p)));
    };
    const beiBewegung = () => {
      cancelAnimationFrame(bild);
      bild = requestAnimationFrame(messen);
    };
    messen();
    window.addEventListener("scroll", beiBewegung, { passive: true });
    window.addEventListener("resize", beiBewegung);
    return () => {
      cancelAnimationFrame(bild);
      window.removeEventListener("scroll", beiBewegung);
      window.removeEventListener("resize", beiBewegung);
    };
  }, [reduzieren]);

  return (
    <div className="fp-comp">
      <div className="fp-comp__chain" ref={ketteRef}>
        <ol className="fp-comp__stages">
          {ETAPPEN.map((etappe, i) => (
            <li
              key={etappe.titel}
              className="fp-comp__stage"
              data-lit={fortschritt >= (i + 1) / 5 ? "true" : "false"}
            >
              <span className="fp-comp__pearl" aria-hidden="true">
                <Icon name={etappe.icon} size={16} />
              </span>
              <div className="fp-comp__text">
                <p className="fp-comp__time">{etappe.zeit}</p>
                <h3 className="fp-comp__title">{t(etappe.titel)}</h3>
                <p className="fp-comp__body">{t(etappe.text)}</p>
              </div>
            </li>
          ))}
        </ol>

        {/* Die Meldungen des Begleiters, wie sie auf dem Telefon ankommen. */}
        <div className="fp-comp__bubbles" aria-hidden="true">
          <p className="fp-comp__bubble" data-show={fortschritt >= 0.35 ? "true" : "false"}>
            {t("landing.compPush1")}
          </p>
          <p className="fp-comp__bubble" data-show={fortschritt >= 0.75 ? "true" : "false"}>
            {t("landing.compPush2")}
          </p>
        </div>

        <p className="fp-comp__hint">{t("landing.compHint")}</p>
      </div>

      <div className="fp-comp__phone">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/landing/mockups/fahrbegleiter-${thema}-${locale}.webp`}
          alt={t("landing.screen11")}
          width={740}
          height={1532}
          loading="lazy"
        />
      </div>

      <p className="fp-comp__privacy">
        <Icon name="locate-fixed" size={15} />
        {t("landing.compPrivacy")}
      </p>
    </div>
  );
}

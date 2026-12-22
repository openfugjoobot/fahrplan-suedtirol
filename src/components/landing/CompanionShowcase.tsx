"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import {
  PEARL_AXIS,
  PEARL_AXIS_STYLE,
  PEARL_NAME_MAIN,
  PEARL_ROW,
  PEARL_TEXT_CENTER_MAIN,
  PEARL_TIME_MAIN,
  pearlNodeOffsetRem,
} from "@/components/ui/pearlChain";
import { Node } from "@/components/companion/companionRows";
import type { NodeRole } from "@/components/companion/rowModel";
import { useAppTheme } from "@/hooks/useAppTheme";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/cn";
import { REDUCED_MOTION_QUERY, prefersReducedMotion } from "@/lib/motion";
import { useT } from "@/i18n/provider";
import type { Locale } from "@/i18n/config";
import type { MessageKey } from "@/i18n/messages";

interface Etappe {
  titel: MessageKey;
  text: MessageKey;
  zeit: string;
  /** Farbe des Abschnitts — dieselbe Zuordnung wie in der App (Fußweg, Bus …). */
  farbe: string;
}

/**
 * Die Beispiel-Fahrt der Sektion. Zeiten sind illustrativ — die Sektion zeigt,
 * wie der Begleiter denkt, nicht die echte Fahrt eines Lesers.
 */
const ETAPPEN: readonly Etappe[] = [
  {
    titel: "landing.compStage1Title",
    text: "landing.compStage1Body",
    zeit: "14:20",
    farbe: "var(--line-walk)",
  },
  {
    titel: "landing.compStage2Title",
    text: "landing.compStage2Body",
    zeit: "14:28",
    farbe: "var(--line-bus)",
  },
  {
    titel: "landing.compStage3Title",
    text: "landing.compStage3Body",
    zeit: "14:41",
    farbe: "var(--brand)",
  },
  {
    titel: "landing.compStage4Title",
    text: "landing.compStage4Body",
    zeit: "14:52",
    farbe: "var(--line-walk)",
  },
];

interface Props {
  locale: Locale;
}

/**
 * Fahrtbegleiter als erzaehlte Fahrt.
 *
 * Die Kette besteht aus den Bausteinen der App (Perlenachse, Knoten und
 * Typografie aus `ui/pearlChain`, Knoten aus `companionRows`) — sie sieht
 * damit aus wie die Etappenkette im Begleiter, nicht wie eine Nachbildung.
 * Die Etappen leuchten mit dem Scroll-Fortschritt auf; bei „Bewegung
 * reduzieren" ist alles sofort fertig und kein Zuhoerer haengt am Fenster.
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

  const rolle = (index: number): NodeRole => {
    if (index === 0) return "start";
    if (index === ETAPPEN.length - 1) return "destination";
    if (index === 2) return "interchange";
    return fortschritt >= 0.45 ? "passed" : "next";
  };

  return (
    <div className="fp-comp">
      <div className="fp-comp__chain" ref={ketteRef}>
        {ETAPPEN.map((etappe, i) => {
          const nodeRolle = rolle(i);
          const oben = i === 0;
          const unten = i === ETAPPEN.length - 1;
          /* Hauptknoten (Start, Ziel, Umstieg) sind gross — wie in der App. */
          const gross = nodeRolle === "start" || nodeRolle === "destination" || nodeRolle === "interchange";
          return (
            <div key={etappe.titel} className={cn(PEARL_ROW, "fp-comp__stage")}>
              <div className="relative flex justify-center self-stretch">
                <span
                  aria-hidden
                  className={PEARL_AXIS}
                  style={{
                    ...PEARL_AXIS_STYLE,
                    background: etappe.farbe,
                    ...(oben ? { top: `${PEARL_TEXT_CENTER_MAIN}rem` } : {}),
                    ...(unten
                      ? { top: "0", bottom: "auto", height: `${PEARL_TEXT_CENTER_MAIN}rem` }
                      : {}),
                  }}
                />
                <span
                  className="flex shrink-0"
                  style={{ marginTop: `${pearlNodeOffsetRem(true, gross)}rem` }}
                >
                  <Node role={nodeRolle} color={etappe.farbe} />
                </span>
              </div>
              <div className="min-w-0 pb-4">
                <p className={PEARL_NAME_MAIN}>{t(etappe.titel)}</p>
                <p className="mt-1 text-sm leading-snug text-[var(--ink-muted)]">{t(etappe.text)}</p>
              </div>
              <div className={cn(PEARL_TIME_MAIN, "whitespace-nowrap text-right")}>
                {etappe.zeit}
              </div>
            </div>
          );
        })}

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

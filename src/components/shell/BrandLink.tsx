"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/provider";

/**
 * Marke: App-Icon plus Titel — EINE Komponente fuer Fahrplanauskunft und
 * Landing Page.
 *
 * Warum das noetig war (30.10.): beide Seiten hatten die Marke getrennt
 * nachgebaut und dabei auseinandergezogen — 18 statt 20 px Schrift, 8 statt
 * 10 px Abstand, andere Farbe im Dunkelmodus, unterschiedliche Hoehe der
 * Leiste. Beim Wechsel zwischen beiden Seiten sprang die Kopfzeile sichtbar.
 *
 * Bewusst ein echtes `<a>` statt `next/link`: der Wechsel zwischen Landing und
 * Auskunft ist ein Anwendungswechsel. Mit `Link` musste man zweimal tippen,
 * weil der erste Tipp nur vorlaedt (`prefetch`) und der Router erst danach
 * navigiert (gemessen 30.10.).
 */
export function BrandLink({ href, className }: { href: string; className?: string }) {
  const t = useT();
  /*
    Dunkelzustand direkt vom `<html>` lesen, nicht aus einem zweiten Theme-Zustand:
    die Wahl liegt in `localStorage` (`fahrplan-theme`) und wird vom Boot-Skript
    vor dem ersten Zeichnen gesetzt. Ein eigener React-Zustand hier waere eine
    dritte Quelle, die wieder auseinanderlaufen kann (genau das war der Fehler
    bei der getrennt gebauten Landing-Marke, gemeldet 30.10.).
  */
  const [darkNow, setDarkNow] = useState(false);
  useEffect(() => {
    const lesen = () => setDarkNow(document.documentElement.dataset.theme === "dark");
    lesen();
    const beobachter = new MutationObserver(lesen);
    beobachter.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => beobachter.disconnect();
  }, []);

  return (
    <a
      href={href}
      data-testid="brand"
      /* Ohne Text (unter 340 px) bleibt der Link trotzdem benannt. */
      aria-label={t("app.title")}
      className={[
        /*
          `min-w-0`: die Marke darf schrumpfen, damit bei grosser Schrift die
          Knoepfe rechts nicht aus dem Bild geschoben werden. Der Text kuerzt
          dann mit Auslassungspunkten.
        */
        "flex min-w-0 items-center gap-2 no-underline hover:no-underline md:gap-2.5",
        className ?? "",
      ].join(" ")}
    >
      {/* Im Dunkelmodus die helle Fassung des Zeichens — sonst steht dort eine
          dunkle Kachel auf dunklem Grund. */}
      <Image
        src={darkNow ? "/icon-bright.svg" : "/icon.svg"}
        alt=""
        width={28}
        height={28}
        priority
        className="size-7 shrink-0 rounded-[var(--radius-badge)]"
      />
      {/*
        `text-base`: mit 22/25 px wurde „fahrplan·südtirol" auf dem Telefon
        auspunktiert (gemeldet 17.12.). Unter 340 px noch eine Stufe kleiner,
        sonst kuerzt es dort weiterhin.
      */}
      <span className="min-w-0 truncate font-[family-name:var(--font-display)] text-[1.05rem] font-bold tracking-[-0.02em] text-[var(--ink)] max-[380px]:text-[0.98rem] max-[340px]:hidden">
        {t("app.title").split("·").map((teil, i) =>
          i === 0 ? teil : (
            <span key={i}>
              <span className="text-[var(--brand)]">·</span>
              {teil}
            </span>
          ),
        )}
      </span>
    </a>
  );
}

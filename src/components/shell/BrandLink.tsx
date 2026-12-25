"use client";

import Image from "next/image";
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
      {/*
        Zwei Zeichen, EINE Wahl — aber die Wahl trifft CSS, nicht React.

        Vorher entschied ein Effekt, welches Bild gezeigt wird. Der Server
        kennt die Darstellung nicht (sie liegt in `localStorage`), lieferte
        also immer die blaue Kachel — und im Dunkelmodus blitzte sie beim
        Neuladen kurz auf, bis die Hydration auf die helle Fassung tauschte
        (gemeldet 21.12.). Jetzt stehen beide im HTML, und `[data-theme]` am
        <html> entscheidet: das Boot-Skript (`theme.ts`) setzt es, bevor der
        erste Frame gezeichnet wird. Kein State, kein Effekt, keine
        Hydration-Differenz — der erste Frame ist schon richtig.
      */}
      <Image
        src="/icon.svg"
        alt=""
        width={28}
        height={28}
        priority
        data-testid="brand-icon-light"
        className="size-7 shrink-0 rounded-[var(--radius-badge)] [[data-theme=dark]_&]:hidden"
      />
      <Image
        src="/icon-bright.svg"
        alt=""
        width={28}
        height={28}
        priority
        data-testid="brand-icon-dark"
        className="hidden size-7 shrink-0 rounded-[var(--radius-badge)] [[data-theme=dark]_&]:block"
      />
      {/*
        Feste Pixelgroesse statt rem: Die Landing Page skaliert bewusst nicht
        mit der App-Schriftgroesse (`textSize.ts`), die Auskunft schon. Mit
        rem stand „fahrplan·südtirol" in der Auskunft deshalb rund 12 % groesser
        als auf der Landing (20,7 statt 18,4 px bei „normal", gemeldet 25.12.).
        Die Marke ist ein Schriftzug, kein Fliesstext, und soll auf beiden
        Seiten gleich gross stehen. 18,4/16,8 px sind genau die Werte, die die
        Landing bisher hatte (1,15 rem und 1,05 rem bei 16 px Wurzel).
        Unter 340 px bleibt nur das Icon.
      */}
      <span className="min-w-0 truncate font-[family-name:var(--font-display)] text-[18.4px] font-bold tracking-[-0.02em] text-[var(--ink)] max-[420px]:text-[16.8px] max-[340px]:hidden">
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

import { notFound } from "next/navigation";
import { BrandLink } from "@/components/shell/BrandLink";
import { Icon } from "@/components/ui/Icon";
import { appPath, isLocale, LOCALES, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";
import { InstallButton } from "@/components/pwa/InstallButton";
import { AppEntryRedirect } from "@/components/pwa/AppEntryRedirect";
import { AnimatedTitle } from "@/components/landing/AnimatedTitle";
import { LiveTicker } from "@/components/landing/LiveTicker";
import { SchnellwahlPreview } from "@/components/landing/SchnellwahlPreview";
import { CompanionShowcase } from "@/components/landing/CompanionShowcase";
import { FeatureHighlights } from "@/components/landing/FeatureHighlights";
import { MapPreview } from "@/components/landing/MapPreview";
import { ScreenStrip, type StripGroup } from "@/components/landing/ScreenStrip";
import { SectionHead } from "@/components/landing/SectionHead";
import { ScrollReveal } from "@/components/landing/ScrollReveal";

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const texte = getMessages(locale as Locale);
  const t = (key: MessageKey) => texte[key];
  /* Auskunft in der Sprache dieses Abschnitts: /de/fahrplan, /it/orari, /en/timetable. */
  const appHref = `/${appPath(locale)}`;

  /*
    Die Ansichten als Filmstreifen: fuenf Gruppen, je eine Aufnahme. Die Zahl
    daneben sagt, dass es drei sind — gezeigt wird die, die die Gruppe traegt.
    Die Reihenfolge erzaehlt die Fahrt: suchen, an der Haltestelle, planen,
    unterwegs, danach.
  */
  const ansichten: readonly StripGroup[] = [
    { name: "suche", alt: "landing.screen6", label: "landing.group1" },
    { name: "abfahrten", alt: "landing.screen1", label: "landing.group2" },
    { name: "verbindungen", alt: "landing.screen3", label: "landing.group3" },
    { name: "fahrbegleiter", alt: "landing.screen11", label: "landing.group4" },
    { name: "meldungen", alt: "landing.screen5", label: "landing.group5" },
  ];

  const fragen = [
    { frage: "landing.q1", antwort: "landing.a1" },
    { frage: "landing.q2", antwort: "landing.a2" },
    { frage: "landing.q3", antwort: "landing.a3" },
    { frage: "landing.q4", antwort: "landing.a4" },
  ] as const;

  return (
    <div className="fp-landing">
      {/* Installierte App: sofort in die Auskunft statt auf die Landing Page. */}
      <AppEntryRedirect href={appHref} />
      <div className="fp-landing__inner">
        <nav className="fp-landing__bar">
          {/*
            Dieselbe Marke wie in der Fahrplanauskunft (`BrandLink`): Schrift,
            Abstand und Dunkelmodus kommen aus einer Quelle.
          */}
          <BrandLink href={`/${locale}/landing`} />
          <div className="fp-landing__langs">
            {/*
              Bewusst ein echtes <a> statt next/link: der Sprachwechsel ist ein
              voller Seitenaufruf (Prefetch liess den ersten Tipp ins Leere
              laufen).
            */}
            {LOCALES.map((eintrag) => (
              <a
                key={eintrag}
                href={`/${eintrag}/landing`}
                aria-current={eintrag === locale ? "true" : undefined}
                hrefLang={eintrag}
                lang={eintrag}
              >
                {eintrag.toUpperCase()}
              </a>
            ))}
          </div>
        </nav>

        {/*
          `<main>` um alles nach der Kopfzeile: Die Landing hatte keins, axe
          meldete `landmark-one-main` und 34-mal `region` (gemessen 07.12.).
        */}
        <main>
          {/*
            Der Hero ist die These, kein Kopfbereich: der Satz links, die
            Abfahrtstafel rechts. Sie ist das einzige Bild im ersten Bildschirm
            und zeigt das Produkt bei der Arbeit.
          */}
          <header className="fp-hero">
            <div className="fp-hero__copy">
              <AnimatedTitle text={t("landing.title")} />
              <p className="fp-hero__sub">{t("landing.subtitle")}</p>
              <div className="fp-hero__actions">
                {/* Echtes <a>: Wechsel der Anwendung, kein Seitenwechsel. */}
                <a className="fp-cta" href={appHref}>
                  {t("landing.cta")}
                  <Icon name="arrow-right" size={17} />
                </a>
                <a className="fp-cta fp-cta--ghost" href="#funktionen">
                  {t("landing.ctaSecondary")}
                </a>
              </div>
              {/* Drei Zusagen, eine Zeile — vorher stand dieselbe Aussage als Pille. */}
              <p className="fp-hero__facts">{t("landing.facts")}</p>
            </div>
            <div className="fp-hero__board">
              {/* Der Live-Ticker: echte Abfahrten, Polling nur bei sichtbarer Seite. */}
              <LiveTicker locale={locale} appHref={appHref} />
            </div>
          </header>

          {/* 01 Schnellwahl: der Ring der App, mit fuenf festen Halten. */}
          <section className="fp-section" id="schnellwahl">
            {/*
              Kopf und Ring stehen nebeneinander: der Ring ist schmal, und
              unter einer vollen Textspalte haette er in einem 1100-px-Kasten
              geschwommen.
            */}
            <div className="fp-spread">
              <SectionHead
                nummer="01"
                rubrik={t("landing.ringEyebrow")}
                titel={t("landing.ringTitle")}
                lead={t("landing.ringLead")}
              />
              <div className="fp-section__body">
                <ScrollReveal>
                  <figure className="fp-figure">
                    <div className="fp-plate fp-plate--ring">
                      <SchnellwahlPreview locale={locale} appHref={appHref} />
                    </div>
                    <figcaption className="fp-figure__caption">
                      {t("landing.ringCaption")}
                    </figcaption>
                  </figure>
                </ScrollReveal>
              </div>
            </div>
          </section>

          {/* 02 Fahrtbegleiter: die erzaehlte Fahrt (Perlenkette). */}
          <section className="fp-section" id="begleiter">
            <SectionHead
              nummer="02"
              rubrik={t("landing.compEyebrow")}
              titel={t("landing.compTitle")}
              lead={t("landing.compLead")}
            />
            <div className="fp-section__body">
              <CompanionShowcase locale={locale} />
            </div>
          </section>

          {/*
            03 Karte: die echte Karte, nur ansehen und schieben. Klicks sind
            aus (Wunsch 31.10.). Keine schwebenden Etiketten mehr — sie
            ueberdeckten den Linienverlauf und lasen sich wie Beschriftungen
            eines Entwurfs.
          */}
          <section className="fp-section" id="karte">
            <SectionHead
              nummer="03"
              rubrik={t("landing.mapEyebrow")}
              titel={t("landing.mapTitle")}
              lead={t("landing.mapNote")}
            />
            <div className="fp-section__body">
              <ScrollReveal>
                <figure className="fp-figure">
                  <div className="fp-plate fp-plate--map">
                    <MapPreview />
                  </div>
                  <figcaption className="fp-figure__caption">
                    {t("landing.mapCaption")}
                  </figcaption>
                </figure>
              </ScrollReveal>
            </div>
          </section>

          {/* 04 Funktionen: drei Zeilen mit Haarlinien, der Rest als eine Zeile. */}
          <section className="fp-section" id="funktionen">
            <SectionHead
              nummer="04"
              rubrik={t("landing.featuresEyebrow")}
              titel={t("landing.featuresTitle")}
              lead={t("landing.featuresLead")}
            />
            <div className="fp-section__body">
              <ScrollReveal>
                <FeatureHighlights />
              </ScrollReveal>
            </div>
          </section>

          {/* 05 Ansichten: ein Filmstreifen, kein laufendes Karussell. */}
          <section className="fp-section" id="ansichten">
            <SectionHead
              nummer="05"
              rubrik={t("landing.screensEyebrow")}
              titel={t("landing.screensTitle")}
              lead={t("landing.screensNote")}
            />
            <div className="fp-section__body">
              <ScrollReveal>
                <ScreenStrip locale={locale} groups={ansichten} />
              </ScrollReveal>
            </div>
          </section>

          {/*
            06 Installieren: die letzte Handlung vor den Fragen. Hier ist der
            Leser ueberzeugt und die Seite fast zu Ende.
          */}
          <section className="fp-section" id="installieren">
            <div className="fp-install">
              <div className="fp-install__text">
                <p className="fp-sechead__index">
                  <span className="fp-sechead__num">06</span>
                  <span className="fp-sechead__rule" aria-hidden="true" />
                  <span className="fp-sechead__label">{t("landing.installEyebrow")}</span>
                </p>
                <h2 className="fp-sechead__title">{t("landing.installTitle")}</h2>
                <p className="fp-sechead__lead">{t("landing.installSub")}</p>
              </div>
              <InstallButton />
            </div>
          </section>

          {/* 07 Fragen */}
          <section className="fp-section" id="fragen">
            <SectionHead
              nummer="07"
              rubrik={t("landing.faqEyebrow")}
              titel={t("landing.faqTitle")}
            />
            <div className="fp-section__body">
              <div className="fp-faq">
                {fragen.map((eintrag) => (
                  <details key={eintrag.frage}>
                    <summary>
                      <span>{t(eintrag.frage)}</span>
                      <Icon name="chevron-down" size={16} className="fp-faq-chevron" />
                    </summary>
                    <p>{t(eintrag.antwort)}</p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        </main>

        <footer className="fp-landing__footer">
          <p className="fp-landing__footerText">{t("landing.disclaimer")}</p>
          <a className="fp-landing__footerLink" href={appHref}>
            {t("landing.cta")}
            <Icon name="arrow-right" size={14} />
          </a>
        </footer>
      </div>
    </div>
  );
}

import { notFound } from "next/navigation";
import { BrandLink } from "@/components/shell/BrandLink";
import { Icon } from "@/components/ui/Icon";
import { appPath, isLocale, LOCALES, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";
import { InstallButton } from "@/components/pwa/InstallButton";
import { AppEntryRedirect } from "@/components/pwa/AppEntryRedirect";
import { LandingTitle } from "@/components/landing/LandingTitle";
import { HeroIllustration } from "@/components/landing/HeroIllustration";
import { NearbyTicker } from "@/components/landing/NearbyTicker";
import { RingShowcase } from "@/components/landing/RingShowcase";
import { CompanionShowcase } from "@/components/landing/CompanionShowcase";
import { FeatureHighlights } from "@/components/landing/FeatureHighlights";
import { ScreenStrip, type StripSlide } from "@/components/landing/ScreenStrip";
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
    Die Ansichten als Karussell: echte Aufnahmen, jede mit eigener
    Beschriftung. Die Reihenfolge erzählt die Fahrt — suchen, an der
    Haltestelle, planen, unterwegs, danach.
  */
  const ansichten: readonly StripSlide[] = [
    { name: "suche", alt: "landing.screen6" },
    { name: "schnellwahl", alt: "landing.screen9" },
    { name: "abfahrten", alt: "landing.screen1" },
    { name: "verbindungen", alt: "landing.screen3" },
    { name: "details", alt: "landing.screen2" },
    { name: "fahrbegleiter", alt: "landing.screen11" },
    { name: "karte", alt: "landing.screen4" },
    { name: "meldungen", alt: "landing.screen5" },
    { name: "tarife", alt: "landing.screen7" },
    { name: "fahrtenbuch", alt: "landing.screen8" },
  ];

  const fragen = [
    { frage: "landing.q1", antwort: "landing.a1" },
    { frage: "landing.q2", antwort: "landing.a2" },
    { frage: "landing.q3", antwort: "landing.a3" },
    { frage: "landing.q4", antwort: "landing.a4" },
    { frage: "landing.q5", antwort: "landing.a5" },
    { frage: "landing.q6", antwort: "landing.a6" },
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
              voller Seitenaufruf (Prefetch ließ den ersten Tipp ins Leere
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
          meldete `landmark-one-main`.
        */}
        <main>
          {/*
            Der Hero ist die These: der Satz links, die alte Route-Illustration
            rechts. Die Abfahrtstafel steht weiter unten als eigene Sektion.
          */}
          <header className="fp-hero">
            <div className="fp-hero__copy">
              <LandingTitle text={t("landing.title")} />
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
              {/* Kosten, Konto, Werbung: eine Zeile statt eines Satzes im Fließtext. */}
              <p className="fp-hero__trust">{t("landing.heroTrust")}</p>
            </div>
            <div className="fp-hero__mark">
              <HeroIllustration />
            </div>
          </header>

          {/*
            01 In der Nähe: die Tafel aus der App, mit Entfernung und
            Gehminuten. Sie erklärt sich neben der Tafel; ein Tipp führt in
            die Auskunft.
          */}
          <section className="fp-section" id="naehe">
            <SectionHead
              nummer="01"
              titel={t("landing.nearbySectionTitle")}
              lead={t("landing.nearbySectionLead")}
            />
            <div className="fp-section__body">
              <ScrollReveal>
                <div className="fp-nearby">
                  <NearbyTicker locale={locale} appHref={appHref} />
                  <p className="fp-nearby__note">{t("landing.nearbyExplain")}</p>
                </div>
              </ScrollReveal>
            </div>
          </section>

          {/*
            02 Der Ring: dieselbe Bühne wie in der Auskunft, über der echten
            Karte. Ziehen oder zwei Halte antippen sucht eine Verbindung.
          */}
          <section className="fp-section" id="ring">
            <SectionHead
              nummer="02"
              titel={t("landing.ringTitle")}
              lead={t("landing.ringLead")}
            />
            <div className="fp-section__body">
              <ScrollReveal>
                <RingShowcase locale={locale} appHref={appHref} />
              </ScrollReveal>
            </div>
          </section>

          {/* 03 Fahrtbegleiter: die erzählte Fahrt (Perlenkette). */}
          <section className="fp-section" id="begleiter">
            <SectionHead
              nummer="03"
              titel={t("landing.compTitle")}
              lead={t("landing.compLead")}
            />
            <div className="fp-section__body">
              <CompanionShowcase locale={locale} />
            </div>
          </section>

          {/* 04 Funktionen: drei Zeilen mit Haarlinien. */}
          <section className="fp-section" id="funktionen">
            <SectionHead
              nummer="04"
              titel={t("landing.featuresTitle")}
              lead={t("landing.featuresLead")}
            />
            <div className="fp-section__body">
              <ScrollReveal>
                <FeatureHighlights />
              </ScrollReveal>
            </div>
          </section>

          {/* 05 Ansichten: echte Aufnahmen im Karussell, kein Autoplay. */}
          <section className="fp-section" id="ansichten">
            <SectionHead
              nummer="05"
              titel={t("landing.screensTitle")}
              lead={t("landing.screensNote")}
            />
            <div className="fp-section__body">
              <ScrollReveal>
                <ScreenStrip locale={locale} slides={ansichten} />
              </ScrollReveal>
            </div>
          </section>

          {/*
            06 Installieren: die letzte Handlung vor den Fragen. Hier ist der
            Leser überzeugt und die Seite fast zu Ende.
          */}
          <section className="fp-section" id="installieren">
            <div className="fp-install">
              <div className="fp-install__text">
                <p className="fp-sechead__index">
                  <span className="fp-sechead__num">06</span>
                  <span className="fp-sechead__rule" aria-hidden="true" />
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
              titel={t("landing.faqTitle")}
              lead={t("landing.faqLead")}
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

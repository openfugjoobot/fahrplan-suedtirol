import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { BrandLink } from "@/components/shell/BrandLink";
import { appPath, isLocale, LOCALES, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";
import { ScreenCarousel } from "@/components/landing/ScreenCarousel";
import { MapPreview } from "@/components/landing/MapPreview";
import { InstallButton } from "@/components/pwa/InstallButton";
import { AppEntryRedirect } from "@/components/pwa/AppEntryRedirect";
import { HeroIllustration } from "@/components/landing/HeroIllustration";
import { ScrollReveal } from "@/components/landing/ScrollReveal";
import { AnimatedTitle } from "@/components/landing/AnimatedTitle";
import { LiveTicker } from "@/components/landing/LiveTicker";
import { SchnellwahlPreview } from "@/components/landing/SchnellwahlPreview";
import { CompanionShowcase } from "@/components/landing/CompanionShowcase";
import { FeatureHighlights } from "@/components/landing/FeatureHighlights";

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const texte = getMessages(locale as Locale);
  const t = (key: MessageKey) => texte[key];
  /* Auskunft in der Sprache dieses Abschnitts: /de/fahrplan, /it/orari, /en/timetable. */
  const appHref = `/${appPath(locale)}`;

  /*
    Kommende Funktionen. Was hier steht, ist beim Umsetzen mit dem Ist
    abgeglichen — der Fahrtbegleiter und die Preise sind fertig und stehen
    weiter unten auf der Seite, nicht mehr hier.
  */
  const demnaechst: Array<{
    titel: "landing.f12Title" | "landing.f14Title";
    text: "landing.f12Body" | "landing.f14Body";
    icon: "info" | "route" | "locate-fixed" | "phone" | "map" | "arrow-down";
    testing?: boolean;
  }> = [
    { titel: "landing.f12Title", text: "landing.f12Body", icon: "phone" },
    { titel: "landing.f14Title", text: "landing.f14Body", icon: "arrow-down" },
  ];

  /*
    Die Ansichten stehen in Dreiergruppen: auf dem Desktop zeigt der Slider
    drei Bilder nebeneinander (`ScreenCarousel`, ab 900 px mit Maus), dort
    ist eine Seite genau eine Gruppe. Die Reihenfolge erzaehlt die Fahrt:
    suchen, an der Haltestelle, planen, unterwegs, danach.
  */
  const gruppen: Array<{ titel: MessageKey; bilder: Array<{ name: string; alt: MessageKey }> }> = [
    {
      titel: "landing.group1",
      bilder: [
        { name: "karte", alt: "landing.screen0" },
        { name: "suche", alt: "landing.screen6" },
        { name: "schnellwahl", alt: "landing.screen10" },
      ],
    },
    {
      titel: "landing.group2",
      bilder: [
        { name: "umkreis", alt: "landing.screen8" },
        { name: "abfahrten", alt: "landing.screen1" },
        { name: "verlauf", alt: "landing.screen2" },
      ],
    },
    {
      titel: "landing.group3",
      bilder: [
        { name: "verbindungen", alt: "landing.screen3" },
        { name: "details", alt: "landing.screen4" },
        { name: "filter", alt: "landing.screen7" },
      ],
    },
    {
      titel: "landing.group4",
      bilder: [
        { name: "fahrbegleiter", alt: "landing.screen11" },
        { name: "begleiter-karte", alt: "landing.screen12" },
        { name: "fahrzeuge", alt: "landing.screen9" },
      ],
    },
    {
      titel: "landing.group5",
      bilder: [
        { name: "tarife", alt: "landing.screen13" },
        { name: "meldungen", alt: "landing.screen5" },
        { name: "fahrtenbuch", alt: "landing.screen14" },
      ],
    },
  ];

  const ansichten = gruppen.flatMap((gruppe) => gruppe.bilder);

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
          <header className="fp-landing__hero">
            <div className="fp-landing__heroCopy">
              <p className="fp-landing__badge">{t("landing.badge")}</p>
              <AnimatedTitle text={t("landing.title")} />
              <p className="fp-landing__sub">{t("landing.subtitle")}</p>
              <div className="fp-landing__actions">
                {/* Echtes <a>: Wechsel der Anwendung, kein Seitenwechsel. */}
                <a className="fp-landing__cta" href={appHref}>
                  {t("landing.cta")}
                  <Icon name="arrow-right" size={17} />
                </a>
                <a className="fp-landing__cta fp-landing__cta--ghost" href="#funktionen">
                  {t("landing.ctaSecondary")}
                </a>
              </div>
              {/* Der Live-Ticker: echte Abfahrten, Polling nur bei sichtbarer Seite. */}
              <div className="fp-landing__tickerSlot">
                <LiveTicker locale={locale} />
              </div>
            </div>
            <HeroIllustration />
          </header>

          {/*
            Schnellwahl: die Ring-Vorschau. Bis die Komponente steht, traegt
            die Sektion ihre Ueberschrift und einen Satz.
          */}
          <section className="fp-landing__section" id="schnellwahl">
            <ScrollReveal>
              <p className="fp-landing__eyebrow">{t("landing.ringEyebrow")}</p>
              <h2 className="fp-landing__h2">{t("landing.ringTitle")}</h2>
              <p className="fp-landing__lead">{t("landing.ringLead")}</p>
            </ScrollReveal>
            <SchnellwahlPreview locale={locale} />
          </section>

          {/* Fahrtbegleiter: die erzaehlte Fahrt (Perlenkette). */}
          <section className="fp-landing__section" id="begleiter">
            <ScrollReveal>
              <p className="fp-landing__eyebrow">{t("landing.compEyebrow")}</p>
              <h2 className="fp-landing__h2">{t("landing.compTitle")}</h2>
              <p className="fp-landing__lead">{t("landing.compLead")}</p>
            </ScrollReveal>
            <CompanionShowcase locale={locale} />
          </section>

          {/*
            Funktionen: drei Highlights plus kurze Liste. Bis die Komponente
            steht, stehen hier Ueberschrift und Lead.
          */}
          <section className="fp-landing__section" id="funktionen">
            <ScrollReveal>
              <p className="fp-landing__eyebrow">{t("landing.badge")}</p>
              <h2 className="fp-landing__h2">{t("landing.featuresTitle")}</h2>
              <p className="fp-landing__lead">{t("landing.featuresLead")}</p>
            </ScrollReveal>
            <FeatureHighlights />
          </section>

          {/*
            Kartenvorschau: die echte Karte, nur ansehen und schieben. Klicks
            sind aus (Wunsch 31.10.).
          */}
          <section className="fp-landing__section" id="karte">
            <ScrollReveal>
              <h2 className="fp-landing__h2">{t("landing.mapTitle")}</h2>
              <p className="fp-landing__lead">{t("landing.mapNote")}</p>
            </ScrollReveal>
            <ScrollReveal>
              <div className="fp-landing__mapFrame">
                {/* Schwebende Etiketten — Deko, die Karte bleibt unbedienbar. */}
                <div className="fp-landing__mapChips" aria-hidden="true">
                  <span>{t("landing.mapChip1")}</span>
                  <span>{t("landing.mapChip2")}</span>
                  <span>{t("landing.mapChip3")}</span>
                </div>
                <MapPreview />
              </div>
            </ScrollReveal>
          </section>

          <section className="fp-landing__section">
            <ScrollReveal>
              <h2 className="fp-landing__h2">{t("landing.screensTitle")}</h2>
              <p className="fp-landing__lead">{t("landing.screensNote")}</p>
            </ScrollReveal>
            <div className="fp-landing__screens fp-landing__screens--single">
              <ScrollReveal>
                <ScreenCarousel
                  names={ansichten.map((e) => e.name)}
                  /* Screenshots in der Sprache dieses Abschnitts. */
                  locale={locale}
                  alt={t("landing.screensTitle")}
                  captions={ansichten.map((e) => t(e.alt))}
                  /* Desktop: eine Unterschrift je Dreiergruppe. */
                  groups={gruppen.map((gruppe) => t(gruppe.titel))}
                  interval={4000}
                />
              </ScrollReveal>
            </div>
          </section>

          <section className="fp-landing__section">
            <ScrollReveal>
              <h2 className="fp-landing__h2">{t("landing.comingSoonTitle")}</h2>
              <p className="fp-landing__lead">{t("landing.comingSoonLead")}</p>
            </ScrollReveal>
            <div className="fp-landing__grid fp-landing__grid--soon">
              {demnaechst.map((eintrag) => (
                <ScrollReveal key={eintrag.titel}>
                  <article className="fp-landing__card fp-landing__card--soon">
                    <div className="fp-landing__cardHead">
                      <Icon name={eintrag.icon} size={18} className="text-[var(--brand)]" />
                      <span className="fp-landing__badgeSoon">
                        {t(eintrag.testing ? "landing.testing" : "landing.comingSoon")}
                      </span>
                    </div>
                    <h3 className="fp-landing__cardTitle" style={{ marginTop: 10 }}>
                      {t(eintrag.titel)}
                    </h3>
                    <p className="fp-landing__cardBody">{t(eintrag.text)}</p>
                  </article>
                </ScrollReveal>
              ))}
            </div>
          </section>

          {/*
            Installations-Block vor den Fragen: hier ist der Leser schon
            ueberzeugt und die Seite fast zu Ende.
          */}
          <section className="fp-landing__section">
            <ScrollReveal>
              <div className="fp-landing__install">
                <div className="fp-landing__installText">
                  <h2 className="fp-landing__h2">{t("landing.installTitle")}</h2>
                  <p className="fp-landing__installSub">{t("landing.installSub")}</p>
                </div>
                <InstallButton />
              </div>
            </ScrollReveal>
          </section>

          <section className="fp-landing__section">
            <ScrollReveal>
              <h2 className="fp-landing__h2">{t("landing.faqTitle")}</h2>
            </ScrollReveal>
            <div className="fp-landing__faq">
              {fragen.map((eintrag) => (
                <ScrollReveal key={eintrag.frage}>
                  <details>
                    <summary>
                      <span>{t(eintrag.frage)}</span>
                      <Icon name="chevron-down" size={16} className="fp-faq-chevron" />
                    </summary>
                    <p>{t(eintrag.antwort)}</p>
                  </details>
                </ScrollReveal>
              ))}
            </div>
          </section>
        </main>

        <footer className="fp-landing__footer">
          <p style={{ margin: 0 }}>{t("landing.disclaimer")}</p>
        </footer>
      </div>
    </div>
  );
}

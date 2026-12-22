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

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const texte = getMessages(locale as Locale);
  const t = (key: MessageKey) => texte[key];
  /* Auskunft in der Sprache dieses Abschnitts: /de/fahrplan, /it/orari, /en/timetable. */
  const appHref = `/${appPath(locale)}`;

  const funktionen = [
    { titel: "landing.f1Title", text: "landing.f1Body", icon: "route" },
    { titel: "landing.f2Title", text: "landing.f2Body", icon: "clock" },
    { titel: "landing.f3Title", text: "landing.f3Body", icon: "bus" },
    { titel: "landing.f4Title", text: "landing.f4Body", icon: "traffic-cone" },
    { titel: "landing.f5Title", text: "landing.f5Body", icon: "sliders-horizontal" },
    /*
      Der Fahrtbegleiter stand hier bis 22.12. unter „demnächst", obwohl er
      seit dem 18.12. laeuft. Neben einem Screenshot davon waere die Karte
      unglaubwuerdig geworden.
    */
    { titel: "landing.f11Title", text: "landing.f11Body", icon: "locate-fixed" },
    { titel: "landing.f15Title", text: "landing.f15Body", icon: "star-filled" },
    { titel: "landing.f8Title", text: "landing.f8Body", icon: "arrow-down" },
  ] as const;

  /*
    Kommende Funktionen. `testing: true` kennzeichnet Kacheln, die schon
    laufen und deshalb das Badge "testing" tragen statt "demnächst".
  */
  const demnaechst: Array<{
    titel: "landing.f12Title" | "landing.f14Title";
    text: "landing.f12Body" | "landing.f14Body";
    icon: "info" | "route" | "locate-fixed" | "phone" | "map" | "arrow-down";
    testing?: boolean;
  }> = [
    /*
      Zwei Punkte (22.12.): die Preise sind gebaut und stehen jetzt bei „Von A
      nach B", der Fahrtbegleiter ist fertig und steht bei den Funktionen.
      Was hier steht, ist wirklich noch nicht da.
    */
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
            Abstand und Dunkelmodus kommen aus einer Quelle. Vorher war die
            Marke hier nachgebaut und beim Wechsel zwischen beiden Seiten
            sichtbar versetzt (gemeldet 30.10.).

            Der Link fuehrt auf die Landing Page selbst — die ist der Einstieg
            der Website; die Auskunft erreicht man ueber den Aufruf-Knopf.
          */}
          <BrandLink href={`/${locale}/landing`} />
          <div className="fp-landing__langs">
            {/*
              Bewusst ein echtes <a> statt next/link: der Sprachwechsel ist ein
              voller Seitenaufruf. Grund: bei next/link musste man auf manchen
              Geraeten zweimal tippen, weil der erste Tipp nur vorlaedt
              (`prefetch`) und der Router erst beim zweiten navigiert. Ein
              normales <a> folgt dem Link sofort — der Preis ist ein Neuladen,
              das bei einem Sprachwechsel ohnehin sinnvoll ist (alles neu).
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
          <div>
            {/*
              Ein Satz vor der Headline (12.11.): sagt in fuenf Woertern, was
              die Seite ist, bevor die Headline den Nutzen verspricht.
            */}
            <p className="fp-landing__badge">{t("landing.badge")}</p>
            <h1 className="fp-landing__title">{t("landing.title")}</h1>
            <p className="fp-landing__sub">{t("landing.subtitle")}</p>
            <div className="fp-landing__actions">
              {/*
                Auch hier ein echtes <a>: der Einstieg in die Fahrplanauskunft
                ist ein Wechsel der Anwendung, kein Seitenwechsel innerhalb
                der Landing — ein voller Aufruf ist ehrlicher und loest beim
                ersten Tipp aus.
              */}
              <a className="fp-landing__cta" href={appHref}>
                {t("landing.cta")}
                <Icon name="arrow-right" size={17} />
              </a>
              {/*
                Zweiter Weg fuer alle, die noch nicht wissen, ob sie die
                Auskunft brauchen: springt zu den Funktionen. Ghost-Stil, damit
                der Hauptaufruf der einzige laute Knopf bleibt.
              */}
              <a className="fp-landing__cta fp-landing__cta--ghost" href="#funktionen">
                {t("landing.ctaSecondary")}
              </a>
            </div>
          </div>
          <HeroIllustration />
</header>

        <section className="fp-landing__section" id="funktionen">
          <ScrollReveal>
            <h2 className="fp-landing__h2">{t("landing.featuresTitle")}</h2>
            <p className="fp-landing__lead">{t("landing.featuresLead")}</p>
          </ScrollReveal>
          {/*
            Sechs gleiche Karten mit Symbol, Titel und Absatz sind das
            Standardraster jeder Produktseite — und sie sagen hier nichts
            Ueber das Produkt. Statt Kisten eine Liste mit Haarlinien: ruhiger,
            dichter, und die Symbole muessen sich nicht in Kaesten behaupten.
          */}
          <div className="fp-landing__features">
            {funktionen.map((eintrag) => (
              <ScrollReveal key={eintrag.titel}>
                <article className="fp-landing__feature">
                  <Icon name={eintrag.icon} size={18} className="fp-landing__featureIcon" />
                  <div className="min-w-0">
                    <h3 className="fp-landing__featureTitle">{t(eintrag.titel)}</h3>
                    <p className="fp-landing__featureBody">{t(eintrag.text)}</p>
                  </div>
                </article>
              </ScrollReveal>
            ))}
          </div>
        </section>

        {/*
          Kartenvorschau: die echte Karte, nur ansehen und schieben. Klicks sind
          aus — niemand soll hier versehentlich einen Kartenpunkt setzen oder in
          den Anwendungszustand greifen (Wunsch 31.10.).
        */}
        <section className="fp-landing__section" id="karte">
          <ScrollReveal>
            <h2 className="fp-landing__h2">{t("landing.mapTitle")}</h2>
            <p className="fp-landing__lead">{t("landing.mapNote")}</p>
          </ScrollReveal>
          <ScrollReveal>
            <div className="fp-landing__mapFrame">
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
          ueberzeugt und die Seite fast zu Ende. Der Knopf steht allein in
          einer ruhigen Flaeche, damit er nicht wie eine zweite Hauptaktion
          wirkt.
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

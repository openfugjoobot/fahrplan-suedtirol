import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { BrandLink } from "@/components/shell/BrandLink";
import { appPath, isLocale, LOCALES, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";
import { ScreenCarousel } from "@/components/landing/ScreenCarousel";
import { MapPreview } from "@/components/landing/MapPreview";
import { InstallButton } from "@/components/pwa/InstallButton";
import { HeroIllustration } from "@/components/landing/HeroIllustration";
import { ScrollReveal } from "@/components/landing/ScrollReveal";

export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const texte = getMessages(locale as Locale);
  const t = (key: MessageKey) => texte[key];
  /* Auskunft in der Sprache dieses Abschnitts: /de/fahrplan, /it/orari, /en/timetable. */
  const appHref = `/${appPath(locale)}`;

  /*
    Drei Punkte statt vier (05.11.): "Drei Sprachen" und "Hell und dunkel"
    beschreiben Bedienung, nicht Nutzen. Was bleibt, ist das Versprechen:
    das ganze Land, echte Zeiten, kein Konto. Die Langtexte stehen als
    sr-only daneben.
  */
  const zahlen = [
    { wert: "landing.s1Value", text: "landing.s1Label" },
    { wert: "landing.s2Value", text: "landing.s2Label" },
    { wert: "landing.s3Value", text: "landing.s3Label" },
  ] as const;

  const funktionen = [
    { titel: "landing.f1Title", text: "landing.f1Body", icon: "route" },
    { titel: "landing.f2Title", text: "landing.f2Body", icon: "clock" },
    { titel: "landing.f3Title", text: "landing.f3Body", icon: "bus" },
    { titel: "landing.f4Title", text: "landing.f4Body", icon: "traffic-cone" },
    { titel: "landing.f5Title", text: "landing.f5Body", icon: "sliders-horizontal" },
    { titel: "landing.f8Title", text: "landing.f8Body", icon: "arrow-down" },
  ] as const;

  /*
    Kommende Funktionen. `testing: true` kennzeichnet Kacheln, die schon
    laufen und deshalb das Badge "testing" tragen statt "demnächst".
  */
  const demnaechst: Array<{
    titel:
      | "landing.f9Title" | "landing.f10Title" | "landing.f11Title"
      | "landing.f12Title" | "landing.f13Title" | "landing.f14Title";
    text:
      | "landing.f9Body" | "landing.f10Body" | "landing.f11Body"
      | "landing.f12Body" | "landing.f13Body" | "landing.f14Body";
    icon: "info" | "route" | "locate-fixed" | "phone" | "map" | "arrow-down";
    testing?: boolean;
  }> = [
    /*
      Drei Punkte statt sechs (31.10.): die Preise sind gebaut und stehen jetzt
      bei „Von A nach B", Kartenstile gibt es schon. Was hier steht, ist
      wirklich noch nicht da.
    */
    { titel: "landing.f10Title", text: "landing.f10Body", icon: "map", testing: true },
    { titel: "landing.f11Title", text: "landing.f11Body", icon: "route" },
    { titel: "landing.f12Title", text: "landing.f12Body", icon: "phone" },
    { titel: "landing.f14Title", text: "landing.f14Body", icon: "arrow-down" },
  ];

  const ansichten = [
    { name: "karte", alt: t("landing.screen0") },
    { name: "suche", alt: t("landing.screen6") },
    { name: "abfahrten", alt: t("landing.screen1") },
    { name: "verlauf", alt: t("landing.screen2") },
    { name: "verbindungen", alt: t("landing.screen3") },
    { name: "details", alt: t("landing.screen4") },
    { name: "meldungen", alt: t("landing.screen5") },
    { name: "filter", alt: t("landing.screen7") },
    { name: "umkreis", alt: t("landing.screen8") },
  ];

  const fragen = [
    { frage: "landing.q1", antwort: "landing.a1" },
    { frage: "landing.q2", antwort: "landing.a2" },
    { frage: "landing.q3", antwort: "landing.a3" },
    { frage: "landing.q4", antwort: "landing.a4" },
  ] as const;

  return (
    <div className="fp-landing">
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
            {/*
              Eine Zeile statt vier Karten (05.11.): im ersten Bildschirm standen
              vier gleich grosse Kacheln neben dem Aufruf und sagten „Hell und
              dunkel" — ein Entwicklerarg, kein Fahrgastarg. Die Langtexte
              bleiben im Markup (sr-only), damit sie nicht verloren gehen, aber
              ohne mit dem Aufruf um den Platz zu konkurrieren.
            */}
            <ul className="fp-landing__facts">
              {zahlen.map((eintrag) => (
                <li className="fp-landing__fact" key={eintrag.wert}>
                  <span className="fp-landing__factValue">{t(eintrag.wert)}</span>
                  <span className="sr-only">— {t(eintrag.text)}</span>
                </li>
              ))}
            </ul>
          </div>
          <HeroIllustration />
</header>

        <section className="fp-landing__section" id="funktionen">
          <ScrollReveal>
            <h2 className="fp-landing__h2">{t("landing.featuresTitle")}</h2>
            <p className="fp-landing__lead">{t("landing.featuresLead")}</p>
          </ScrollReveal>
          <div className="fp-landing__grid">
            {funktionen.map((eintrag) => (
              <ScrollReveal key={eintrag.titel}>
                <article className="fp-landing__card">
                  <div className="fp-landing__cardHead">
                    <Icon name={eintrag.icon} size={18} className="text-[var(--brand)]" />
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
                captions={ansichten.map((e) => e.alt)}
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
                  <summary>{t(eintrag.frage)}</summary>
                  <p>{t(eintrag.antwort)}</p>
                </details>
              </ScrollReveal>
            ))}
          </div>
        </section>

        <footer className="fp-landing__footer">
          <p style={{ margin: 0 }}>{t("landing.disclaimer")}</p>
        </footer>
      </div>
    </div>
  );
}

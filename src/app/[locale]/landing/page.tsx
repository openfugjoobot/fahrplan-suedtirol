import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { isLocale, LOCALES, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";
import { ScreenCarousel, ScreenCarouselFallback } from "@/components/landing/ScreenCarousel";
import { ScrollReveal } from "@/components/landing/ScrollReveal";

/**
 * Landing Page: die Seite, die man weitergibt, wenn es nicht um eine konkrete
 * Verbindung geht. Der Knopf oben rechts und der Hauptknopf führen in die
 * Fahrplanauskunft.
 *
 * Die Seite ist gemischt: der Grundaufbau ist Server-Komponente, nur der
 * Screenshot-Wechesler und die Scroll-Animationen sind Client-Komponenten.
 */
export default async function LandingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const texte = getMessages(locale as Locale);
  const t = (key: MessageKey) => texte[key];
  const appHref = `/${locale}`;

  const zahlen = [
    { wert: "landing.s1Value", text: "landing.s1Label" },
    { wert: "landing.s2Value", text: "landing.s2Label" },
    { wert: "landing.s3Value", text: "landing.s3Label" },
    { wert: "landing.s4Value", text: "landing.s4Label" },
  ] as const;

  const funktionen = [
    { titel: "landing.f1Title", text: "landing.f1Body", icon: "route", bald: undefined },
    { titel: "landing.f2Title", text: "landing.f2Body", icon: "clock", bald: undefined },
    { titel: "landing.f3Title", text: "landing.f3Body", icon: "bus", bald: undefined },
    { titel: "landing.f4Title", text: "landing.f4Body", icon: "traffic-cone", bald: undefined },
    { titel: "landing.f5Title", text: "landing.f5Body", icon: "sliders-horizontal", bald: undefined },
    { titel: "landing.f6Title", text: "landing.f6Body", icon: "arrow-up-right", bald: undefined },
    { titel: "landing.f7Title", text: "landing.f7Body", icon: "contrast", bald: undefined },
    { titel: "landing.f8Title", text: "landing.f8Body", icon: "arrow-down", bald: undefined },
    { titel: "landing.f9Title", text: "landing.f9Body", icon: "info", bald: true },
    { titel: "landing.f10Title", text: "landing.f10Body", icon: "route", bald: true },
    { titel: "landing.f11Title", text: "landing.f11Body", icon: "locate-fixed", bald: true },
  ] as const satisfies Array<{ titel: MessageKey; text: MessageKey; icon: string; bald?: true }>;

  const ansichten = [
    { names: ["abfahrten"], alt: t("landing.screen1") },
    { names: ["verlauf"], alt: t("landing.screen2") },
    { names: ["verbindungen", "verbindungen-details"], alt: t("landing.screen3") },
    { names: ["details"], alt: t("landing.screen4") },
    { names: ["meldungen"], alt: t("landing.screen5") },
  ];

  const fragen = [
    { frage: "landing.q1", antwort: "landing.a1" },
    { frage: "landing.q2", antwort: "landing.a2" },
    { frage: "landing.q3", antwort: "landing.a3" },
  ] as const;

  return (
    <div className="fp-landing">
      <div className="fp-landing__inner">
        <nav className="fp-landing__bar">
          <Link className="fp-landing__brand" href={appHref}>
            <Image src="/icon.svg" alt="" width={28} height={28} />
            <span>
              fahrplan<span className="text-[var(--brand)]">·</span>südtirol
            </span>
          </Link>
          <div className="fp-landing__langs">
            {LOCALES.map((eintrag) => (
              <Link
                key={eintrag}
                href={`/${eintrag}/landing`}
                aria-current={eintrag === locale ? "true" : undefined}
                hrefLang={eintrag}
              >
                {eintrag.toUpperCase()}
              </Link>
            ))}
          </div>
        </nav>

        <header className="fp-landing__hero">
          <div>
            <p className="fp-landing__badge">
              <Icon name="arrow-down" size={13} />
              {t("landing.badge")}
            </p>
            <h1 className="fp-landing__title">{t("landing.title")}</h1>
            <p className="fp-landing__sub">{t("landing.subtitle")}</p>
            <div className="fp-landing__actions">
              <Link className="fp-landing__cta" href={appHref}>
                {t("landing.cta")}
                <Icon name="arrow-right" size={17} />
              </Link>
              <Link className="fp-landing__cta fp-landing__cta--ghost" href="#funktionen">
                {t("landing.ctaSecondary")}
              </Link>
            </div>
            <div className="fp-landing__stats">
              {zahlen.map((eintrag) => (
                <div className="fp-landing__stat" key={eintrag.wert}>
                  <p className="fp-landing__statValue">{t(eintrag.wert)}</p>
                  <p className="fp-landing__statLabel">{t(eintrag.text)}</p>
                </div>
              ))}
            </div>
          </div>
          <ScrollReveal>
            <ScreenCarousel names={["abfahrten"]} alt={t("landing.screen1")} interval={5000} />
          </ScrollReveal>
        </header>

        <section className="fp-landing__section" id="funktionen">
          <ScrollReveal>
            <h2 className="fp-landing__h2">{t("landing.featuresTitle")}</h2>
          </ScrollReveal>
          <div className="fp-landing__grid">
            {funktionen.map((eintrag) => (
              <ScrollReveal key={eintrag.titel}>
                <article
                  className={`fp-landing__card${eintrag.bald ? " fp-landing__card--soon" : ""}`}
                >
                  <div className="fp-landing__cardHead">
                    <Icon name={eintrag.icon} size={18} className="text-[var(--brand)]" />
                    {eintrag.bald ? <span className="fp-landing__badgeSoon">{t("landing.comingSoon")}</span> : null}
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

        <section className="fp-landing__section">
          <ScrollReveal>
            <h2 className="fp-landing__h2">{t("landing.screensTitle")}</h2>
            <p className="fp-landing__lead">{t("landing.screensNote")}</p>
          </ScrollReveal>
          <div className="fp-landing__screens">
            {ansichten.map((eintrag) => (
              <ScrollReveal key={eintrag.names[0]}>
                <ScreenCarousel
                  names={eintrag.names}
                  alt={eintrag.alt}
                  interval={4000}
                />
                <p className="fp-landing__caption">{eintrag.alt}</p>
              </ScrollReveal>
            ))}
          </div>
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
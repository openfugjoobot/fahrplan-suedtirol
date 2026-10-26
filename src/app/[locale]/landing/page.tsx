import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { isLocale, LOCALES, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";
import { ScreenCarousel } from "@/components/landing/ScreenCarousel";
import { HeroIllustration } from "@/components/landing/HeroIllustration";
import { ScrollReveal } from "@/components/landing/ScrollReveal";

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
    { titel: "landing.f1Title", text: "landing.f1Body", icon: "route" },
    { titel: "landing.f2Title", text: "landing.f2Body", icon: "clock" },
    { titel: "landing.f3Title", text: "landing.f3Body", icon: "bus" },
    { titel: "landing.f4Title", text: "landing.f4Body", icon: "traffic-cone" },
    { titel: "landing.f5Title", text: "landing.f5Body", icon: "sliders-horizontal" },
    { titel: "landing.f6Title", text: "landing.f6Body", icon: "arrow-up-right" },
    { titel: "landing.f7Title", text: "landing.f7Body", icon: "contrast" },
    { titel: "landing.f8Title", text: "landing.f8Body", icon: "arrow-down" },
  ] as const;

  const demnaechst = [
    { titel: "landing.f9Title", text: "landing.f9Body", icon: "info" },
    { titel: "landing.f10Title", text: "landing.f10Body", icon: "route" },
    { titel: "landing.f11Title", text: "landing.f11Body", icon: "locate-fixed" },
    { titel: "landing.f12Title", text: "landing.f12Body", icon: "phone" },
    { titel: "landing.f13Title", text: "landing.f13Body", icon: "map" },
  ] as const;

  const ansichten = [
    { names: ["abfahrten", "stop-departures"], alt: t("landing.screen1") },
    { names: ["verbindungen", "search-suggest"], alt: t("landing.screen3") },
    { names: ["verlauf"], alt: t("landing.screen2") },
    { names: ["details"], alt: t("landing.screen4") },
    { names: ["meldungen"], alt: t("landing.screen5") },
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
          <HeroIllustration />
</header>

        <section className="fp-landing__section" id="funktionen">
          <ScrollReveal>
            <h2 className="fp-landing__h2">{t("landing.featuresTitle")}</h2>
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
            <h2 className="fp-landing__h2">{t("landing.comingSoonTitle")}</h2>
          </ScrollReveal>
          <div className="fp-landing__grid">
            {demnaechst.map((eintrag) => (
              <ScrollReveal key={eintrag.titel}>
                <article className="fp-landing__card fp-landing__card--soon">
                  <div className="fp-landing__cardHead">
                    <Icon name={eintrag.icon} size={18} className="text-[var(--brand)]" />
                    <span className="fp-landing__badgeSoon">{t("landing.comingSoon")}</span>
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

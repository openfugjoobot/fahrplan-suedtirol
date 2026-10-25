import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { isLocale, LOCALES, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";
import { ScreenCarousel } from "@/components/landing/ScreenCarousel";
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
  ] as const;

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
          <div className="fp-landing__illo">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" fill="none" className="fp-landing__illoSvg">
              <g className="fp-illo__mtn">
                <path className="fp-illo__mtn1" d="M-20 400 V290 L96 196 L188 284 L286 180 L392 286 L470 220 L532 78 V400 Z" fill="var(--brand-soft)" opacity="0.9"/>
                <path className="fp-illo__mtn2" d="M-20 400 V348 L120 262 L232 356 L344 258 L452 352 L532 310 V400 Z" fill="var(--brand-faded)" opacity="0.85"/>
              </g>
              <g className="fp-illo__line">
                <path className="fp-illo__route" d="M56 230 L152 130 L208 180 L300 82 L352 138 L456 230" stroke="var(--brand)" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" opacity="0.97"/>
                <circle className="fp-illo__stop" cx="152" cy="130" r="26" fill="var(--brand)"/><circle className="fp-illo__stop" cx="152" cy="130" r="11" fill="var(--surface)"/>
                <circle className="fp-illo__stop" cx="300" cy="82" r="29" fill="var(--brand)"/><circle className="fp-illo__stop" cx="300" cy="82" r="12" fill="var(--surface)"/>
                <circle className="fp-illo__stop" cx="352" cy="138" r="24" fill="var(--brand)"/><circle className="fp-illo__stop" cx="352" cy="138" r="10" fill="var(--surface)"/>
              </g>
              <g className="fp-illo__vehicles" fill="none" stroke="var(--brand)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <g className="fp-illo__bus" transform="translate(84, 210) scale(4.5)">
                  <path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><path d="M9 18h5"/><circle cx="16" cy="18" r="2"/>
                </g>
                <g className="fp-illo__cable" transform="translate(208, 210) scale(4.5)">
                  <path d="M8 3.1V7a4 4 0 0 0 8 0V3.1"/><path d="m9 15-1-1"/><path d="m15 15 1-1"/><path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/>
                </g>
                <g className="fp-illo__train" transform="translate(332, 210) scale(4.5)">
                  <path d="M10 3h.01"/><path d="M14 2h.01"/><path d="m2 9 20-5"/><path d="M12 12V6.5"/><rect width="16" height="10" x="4" y="12" rx="3"/><path d="M9 12v5"/><path d="M15 12v5"/><path d="M4 17h16"/>
                </g>
              </g>
            </svg>
          </div>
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

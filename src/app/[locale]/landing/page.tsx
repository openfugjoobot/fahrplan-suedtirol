import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { isLocale, LOCALES, type Locale } from "@/i18n/config";
import { getMessages, type MessageKey } from "@/i18n/messages";

/**
 * Landing Page: die Seite, die man weitergibt, wenn es nicht um eine konkrete
 * Verbindung geht. Der Knopf oben rechts und der Hauptknopf führen in die
 * Fahrplanauskunft.
 *
 * Als Server-Komponente gebaut: sie zeigt nur Text, Bilder und Links, braucht
 * also keine Interaktion. Die Sprache kommt aus dem Abschnitt der Adresse, der
 * Text aus demselben Katalog wie die App.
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
    { datei: "meldungen.png", text: "landing.screen5" },
    { datei: "verbindungen.png", text: "landing.screen3" },
    { datei: "details.png", text: "landing.screen4" },
    { datei: "abfahrten.png", text: "landing.screen1" },
    { datei: "verlauf.png", text: "landing.screen2" },
  ] as const;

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
          <figure className="fp-landing__phone fp-landing__heroShot">
            <Image
              src="/landing/verlauf.png"
              alt={t("landing.screen2")}
              width={780}
              height={1688}
              priority
            />
          </figure>
        </header>

        <section className="fp-landing__section" id="funktionen">
          <h2 className="fp-landing__h2">{t("landing.featuresTitle")}</h2>
          <div className="fp-landing__grid">
            {funktionen.map((eintrag) => (
              <article
                className={`fp-landing__card${eintrag.bald ? " fp-landing__card--soon" : ""}`}
                key={eintrag.titel}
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
            ))}
          </div>
        </section>

        <section className="fp-landing__section">
          <h2 className="fp-landing__h2">{t("landing.screensTitle")}</h2>
          <p className="fp-landing__lead">{t("landing.screensNote")}</p>
          <div className="fp-landing__screens">
            {ansichten.map((eintrag) => (
              <figure className="fp-landing__phone" key={eintrag.datei}>
                <Image
                  src={`/landing/${eintrag.datei}`}
                  alt={t(eintrag.text)}
                  width={780}
                  height={1688}
                  sizes="(min-width: 900px) 20vw, 45vw"
                />
                <figcaption className="fp-landing__caption">{t(eintrag.text)}</figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="fp-landing__section">
          <h2 className="fp-landing__h2">{t("landing.faqTitle")}</h2>
          <div className="fp-landing__faq">
            {fragen.map((eintrag) => (
              <details key={eintrag.frage}>
                <summary>{t(eintrag.frage)}</summary>
                <p>{t(eintrag.antwort)}</p>
              </details>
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
